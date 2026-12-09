import { useEffect, useRef, useState } from 'react';
import { SearchConfig, type SearchEngine, type SearchSettings } from '../../lib/config';
import { resolveLocale, t } from '../../lib/i18n';

const FALLBACK_ICONS: Record<string, string> = {
    Google: '🔍',
    百度: '🔎',
    必应: '🔍',
    搜狗: '🔍',
    知乎: '💡',
    微博: '📱',
    微信: '💬',
    淘宝: '🛒',
    京东: '🛒',
    天猫: '🛍️',
    亚马逊: '📦',
    YouTube: '📺',
    GitHub: '💻',
    'Stack Overflow': '💻',
    维基百科: '📚',
    豆瓣: '📖'
};

function getFallbackIcon(engine: SearchEngine): string {
    for (const [name, icon] of Object.entries(FALLBACK_ICONS)) {
        if (engine.name.includes(name)) return icon;
    }
    return '🔍';
}

function EngineIcon({ engine }: { engine: SearchEngine }) {
    const [failed, setFailed] = useState(false);
    const faviconUrl = SearchConfig.faviconUrl(engine);
    return (
        <div className="engine-icon">
            {faviconUrl && !failed ? (
                <img src={faviconUrl} alt="" onError={() => setFailed(true)} />
            ) : (
                <span className="fallback-icon">{getFallbackIcon(engine)}</span>
            )}
        </div>
    );
}

export default function PopupApp() {
    const [searchEngines, setSearchEngines] = useState<SearchEngine[]>([]);
    const [settings, setSettings] = useState<SearchSettings>(() => SearchConfig.defaultSettings());
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [currentTabUrl, setCurrentTabUrl] = useState('');
    const [query, setQuery] = useState('');
    const [hint, setHint] = useState<{ message: string; isError: boolean }>({ message: '', isError: false });
    const [queryInvalid, setQueryInvalid] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [shortcutText, setShortcutText] = useState('Alt+Shift+P / N');
    const [shortcutUnbound, setShortcutUnbound] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const activeItemRef = useRef<HTMLAnchorElement>(null);

    const locale = resolveLocale(settings.language);
    const tr = (key: Parameters<typeof t>[1], params?: Record<string, string | number>) => t(locale, key, params);
    const enabledEngines = searchEngines.filter(engine => engine && engine.enabled && engine.name && engine.url);

    useEffect(() => {
        document.title = t(locale, 'appName');
        document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
    }, [locale]);

    useEffect(() => {
        let active = true;
        const init = async () => {
            try {
                const state = await SearchConfig.read();
                let tabUrl = '';
                try {
                    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
                    tabUrl = tab?.url || '';
                } catch {}
                if (!active) return;

                const enabled = state.searchEngines.filter(e => e && e.enabled && e.name && e.url);
                const matched = SearchConfig.matchEngine(tabUrl, state.searchEngines);
                let nextIndex = state.currentIndex;
                if (matched) {
                    const pos = enabled.indexOf(matched.engine);
                    if (pos >= 0) nextIndex = pos;
                } else if (tabUrl && enabled.length) {
                    const byHost = enabled.findIndex(e => {
                        try {
                            return tabUrl.includes(new URL(e.url.replace(/%s/g, '')).hostname);
                        } catch {
                            return false;
                        }
                    });
                    if (byHost >= 0) nextIndex = byHost;
                }

                setSearchEngines(state.searchEngines);
                setSettings(state.settings);
                setCurrentTabUrl(tabUrl);
                setSelectedIndex(enabled.length ? Math.min(nextIndex, enabled.length - 1) : 0);

                const nextLocale = resolveLocale(state.settings.language);
                if (state.settings.popupSearchBoxEnabled) {
                    const extracted = matched ? matched.query : SearchConfig.extractQuery(tabUrl, state.searchEngines);
                    if (extracted) {
                        setQuery(extracted);
                        setHint({ message: t(nextLocale, 'popupHintPrefilled'), isError: false });
                    } else {
                        setHint({ message: t(nextLocale, 'popupHintDefault'), isError: false });
                    }
                    setTimeout(() => {
                        const input = inputRef.current;
                        if (input) {
                            input.focus();
                            if (extracted) input.setSelectionRange(extracted.length, extracted.length);
                        }
                    }, 0);
                }

                try {
                    const cmds = await browser.commands.getAll();
                    const pre = cmds.find(c => c.name === 'switch-pre')?.shortcut;
                    const next = cmds.find(c => c.name === 'switch-next')?.shortcut;
                    if (active) {
                        if (pre && next) {
                            setShortcutUnbound(false);
                            setShortcutText(`${pre} / ${next}`);
                        } else if (pre || next) {
                            setShortcutUnbound(false);
                            setShortcutText(pre || next || '');
                        } else {
                            setShortcutUnbound(true);
                            setShortcutText('');
                        }
                    }
                } catch {}
            } catch (error) {
                if (active) setLoadError(t(resolveLocale(settings.language), 'popupLoadError', { error: (error as Error).message }));
            } finally {
                if (active) setLoading(false);
            }
        };
        void init();

        const onStorageChanged = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, namespace: string) => {
            if (namespace === 'sync' && (changes.searchEngines || changes.settings)) {
                void SearchConfig.read().then(state => {
                    if (!active) return;
                    setSearchEngines(state.searchEngines);
                    setSettings(state.settings);
                });
            }
            if (namespace === 'local' && changes.currentIndex && typeof changes.currentIndex.newValue === 'number') {
                setSelectedIndex(changes.currentIndex.newValue);
            }
        };
        browser.storage.onChanged.addListener(onStorageChanged);
        return () => {
            active = false;
            browser.storage.onChanged.removeListener(onStorageChanged);
        };
    }, []);

    const runSearch = async (engineIndex: number, openInNewTabOverride?: boolean) => {
        const typed = settings.popupSearchBoxEnabled ? query.trim() : '';
        const finalQuery = typed || SearchConfig.extractQuery(currentTabUrl, searchEngines);
        if (!finalQuery) {
            if (settings.popupSearchBoxEnabled) {
                setQueryInvalid(true);
                setHint({ message: tr('popupHintEmptyQuery'), isError: true });
                inputRef.current?.focus();
            }
            return;
        }
        try {
            const latest = await SearchConfig.read();
            const enabled = latest.searchEngines.filter(e => e && e.enabled && e.name && e.url);
            if (engineIndex < 0 || engineIndex >= enabled.length) return;
            setSelectedIndex(engineIndex);
            await browser.storage.local.set({ currentIndex: engineIndex });
            const fullIndex = latest.searchEngines.indexOf(enabled[engineIndex]);
            const message: { action: 'search'; index: number; query: string; openInNewTab?: boolean } = {
                action: 'search',
                index: fullIndex,
                query: finalQuery
            };
            if (typeof openInNewTabOverride === 'boolean') message.openInNewTab = openInNewTabOverride;
            const response = await browser.runtime.sendMessage(message) as { success?: boolean; error?: string } | undefined;
            if (response?.success) {
                window.close();
            } else if (response?.error) {
                setHint({ message: response.error, isError: true });
            }
        } catch (error) {
            setHint({ message: tr('popupSearchFailed', { error: (error as Error).message }), isError: true });
        }
    };

    const moveSelection = (delta: number) => {
        if (!enabledEngines.length) return;
        setSelectedIndex(prev => (prev + delta + enabledEngines.length) % enabledEngines.length);
        setTimeout(() => activeItemRef.current?.scrollIntoView({ block: 'nearest' }), 0);
    };

    return (
        <>
            {settings.popupSearchBoxEnabled && (
                <div id="searchBoxWrap" className="search-box-wrap">
                    <div className="search-box">
                        <span className="search-icon" aria-hidden="true">
                            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z" />
                            </svg>
                        </span>
                        <input
                            ref={inputRef}
                            type="text"
                            id="searchInput"
                            className="search-input"
                            placeholder={tr('popupSearchPlaceholder')}
                            autoComplete="off"
                            spellCheck={false}
                            aria-label={tr('popupSearchAria')}
                            aria-invalid={queryInvalid || undefined}
                            value={query}
                            onChange={e => {
                                setQuery(e.target.value);
                                setQueryInvalid(false);
                                setHint({ message: tr('popupHintDefault'), isError: false });
                            }}
                            onKeyDown={e => {
                                if (e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    moveSelection(1);
                                } else if (e.key === 'ArrowUp') {
                                    e.preventDefault();
                                    moveSelection(-1);
                                } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                    e.preventDefault();
                                    void runSearch(selectedIndex, (e.metaKey || e.ctrlKey) ? true : undefined);
                                }
                            }}
                        />
                        {query && (
                            <button
                                type="button"
                                id="clearQuery"
                                className="clear-btn"
                                title={tr('popupClear')}
                                aria-label={tr('popupClear')}
                                onClick={() => {
                                    setQuery('');
                                    setQueryInvalid(false);
                                    setHint({ message: tr('popupHintDefault'), isError: false });
                                    inputRef.current?.focus();
                                }}
                            >
                                ×
                            </button>
                        )}
                    </div>
                    <p id="queryHint" className={`query-hint${hint.isError ? ' is-error' : ''}`} role="status" aria-live="polite">
                        {hint.message || tr('popupHintDefault')}
                    </p>
                </div>
            )}

            <div className={`content${settings.popupSearchBoxEnabled ? ' has-search-box' : ''}`}>
                <div id="searchEngines" className="search-engines">
                    {loading ? (
                        <div className="loading">{tr('popupLoading')}</div>
                    ) : loadError ? (
                        <div className="error">{loadError}</div>
                    ) : !enabledEngines.length ? (
                        <div className="loading">{tr('popupNoEngines')}</div>
                    ) : (
                        enabledEngines.map((engine, index) => {
                            const isCurrent = index === selectedIndex;
                            return (
                                <a
                                    key={`${engine.url}-${index}`}
                                    ref={isCurrent ? activeItemRef : undefined}
                                    href="#"
                                    className={`engine-item${isCurrent ? ' current' : ''}`}
                                    data-index={index}
                                    onClick={e => {
                                        e.preventDefault();
                                        void runSearch(index, (e.metaKey || e.ctrlKey) ? true : undefined);
                                    }}
                                    onAuxClick={e => {
                                        if (e.button !== 1) return;
                                        e.preventDefault();
                                        void runSearch(index, true);
                                    }}
                                >
                                    <EngineIcon engine={engine} />
                                    <span className="engine-name">{engine.name}</span>
                                    <span className="engine-status">{isCurrent ? tr('popupStatusCurrent') : tr('popupStatusSearch')}</span>
                                </a>
                            );
                        })
                    )}
                </div>
            </div>

            <footer className="footer">
                <span className="footer-shortcut">
                    {shortcutUnbound ? tr('popupShortcutUnbound') : tr('popupFooterShortcut', { shortcut: shortcutText })}
                </span>
                <a className="settings-link" href="options.html" target="_blank" rel="noopener noreferrer">{tr('popupSettings')}</a>
            </footer>
        </>
    );
}
