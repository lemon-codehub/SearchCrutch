import { useEffect, useState } from 'react';
import { SearchConfig, type MatchedEngine, type SearchEngine, type SearchState, type SwitcherMode } from '../../lib/config';
import { resolveLocale, t } from '../../lib/i18n';

const ICONS = {
    search: 'M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
    toCapsule: 'M4 14h16a3 3 0 0 1 0 6H4a3 3 0 0 1 0-6zM8 10V4M16 10V4',
    toDock: 'M18 4h2v16h-2zM4 8h10v8H4z',
    collapse: 'M9 18l6-6-6-6',
    close: 'M18 6L6 18M6 6l12 12'
} as const;

function SvgIcon({ d, size = 14 }: { d: string; size?: number }) {
    return (
        <svg
            viewBox="0 0 24 24"
            width={size}
            height={size}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d={d} />
        </svg>
    );
}

function EngineIcon({ engine }: { engine: SearchEngine }) {
    const [failed, setFailed] = useState(false);
    const url = SearchConfig.faviconUrl(engine);
    const fallback = (engine.name || '?').trim().slice(0, 1).toUpperCase();

    return (
        <span className="sc-engine-icon" aria-hidden="true">
            {url && !failed ? (
                <img
                    src={url}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed(true)}
                />
            ) : (
                <span className="sc-engine-fallback">{fallback}</span>
            )}
        </span>
    );
}

export default function SwitcherApp() {
    const [state, setState] = useState<SearchState | null>(null);
    const [href, setHref] = useState(() => window.location.href);
    const [dismissed, setDismissed] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [dockOpen, setDockOpen] = useState(false);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                const next = await SearchConfig.read();
                if (active) setState(next);
            } catch (error) {
                console.error('便捷搜索悬浮切换条初始化失败:', error);
            }
        };
        void load();

        const onStorageChanged = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, namespace: string) => {
            if (namespace === 'sync' && (changes.searchEngines || changes.settings)) {
                void load();
            }
        };
        browser.storage.onChanged.addListener(onStorageChanged);

        const checkUrl = () => {
            setHref(prev => (prev === window.location.href ? prev : window.location.href));
        };
        window.addEventListener('popstate', checkUrl);
        window.addEventListener('hashchange', checkUrl);
        const timer = window.setInterval(checkUrl, 800);

        return () => {
            active = false;
            browser.storage.onChanged.removeListener(onStorageChanged);
            window.removeEventListener('popstate', checkUrl);
            window.removeEventListener('hashchange', checkUrl);
            window.clearInterval(timer);
        };
    }, []);

    if (dismissed || !state || !state.settings.floatingSwitcherEnabled) return null;

    const match: MatchedEngine | null = SearchConfig.matchEngine(href, state.searchEngines);
    if (!match) return null;

    const enabled = state.searchEngines.filter(engine => engine && engine.enabled && engine.name && engine.url);
    if (!enabled.length) return null;

    const mode: SwitcherMode = state.settings.floatingSwitcherMode === 'capsule' ? 'capsule' : 'dock';
    const locale = resolveLocale(state.settings.language);
    const tr = (key: Parameters<typeof t>[1], params?: Record<string, string | number>) => t(locale, key, params);

    const navigateToEngine = (engine: SearchEngine, forceNewTab = false) => {
        let url: string;
        try {
            url = SearchConfig.searchUrl(engine, match.query);
        } catch {
            return;
        }
        if (forceNewTab || state.settings.openInNewTab) {
            window.open(url, '_blank', 'noopener,noreferrer');
        } else {
            window.location.href = url;
        }
    };

    const toggleMode = async () => {
        const nextMode: SwitcherMode = mode === 'capsule' ? 'dock' : 'capsule';
        const nextSettings = { ...state.settings, floatingSwitcherMode: nextMode };
        setState({ ...state, settings: nextSettings });
        setCollapsed(false);
        setDockOpen(false);
        try {
            await browser.storage.sync.set({ settings: nextSettings });
        } catch (error) {
            console.error('保存悬浮切换条样式失败:', error);
        }
    };

    if (mode === 'dock') {
        return (
            <div className={`sc-dock${dockOpen ? ' is-open' : ''}`} data-mode="dock" role="region" aria-label={tr('switcherRegionAria')}>
                <button
                    type="button"
                    className="sc-dock-handle"
                    title={tr('switcherHandleTitle')}
                    aria-label={tr('switcherHandleAria')}
                    aria-expanded={dockOpen}
                    onClick={() => setDockOpen(open => !open)}
                >
                    <SvgIcon d={ICONS.search} size={16} />
                    <span className="sc-dock-grip" aria-hidden="true" />
                </button>
                <div className="sc-dock-panel">
                    <div className="sc-dock-header">
                        <span className="sc-dock-title">{tr('switcherPanelTitle')}</span>
                        <div className="sc-actions">
                            <button
                                type="button"
                                className="sc-icon-btn"
                                data-action="toggle-mode"
                                title={tr('switcherToCapsule')}
                                aria-label={tr('switcherToCapsule')}
                                onClick={e => { e.stopPropagation(); void toggleMode(); }}
                            >
                                <SvgIcon d={ICONS.toCapsule} />
                            </button>
                            <button
                                type="button"
                                className="sc-icon-btn"
                                data-action="dismiss"
                                title={tr('switcherDismiss')}
                                aria-label={tr('switcherDismiss')}
                                onClick={e => { e.stopPropagation(); setDismissed(true); }}
                            >
                                <SvgIcon d={ICONS.close} />
                            </button>
                        </div>
                    </div>
                    <div className="sc-dock-list">
                        {enabled.map((engine, idx) => {
                            const isActive = engine === match.engine;
                            return (
                                <button
                                    key={`${engine.url}-${idx}`}
                                    type="button"
                                    className={`sc-engine-btn${isActive ? ' is-active' : ''}`}
                                    data-engine-name={engine.name}
                                    aria-current={isActive ? 'true' : undefined}
                                    onClick={e => { if (!isActive) navigateToEngine(engine, e.metaKey || e.ctrlKey); }}
                                    onAuxClick={e => { if (e.button === 1 && !isActive) { e.preventDefault(); navigateToEngine(engine, true); } }}
                                >
                                    <span className="sc-engine-main">
                                        <EngineIcon engine={engine} />
                                        <span className="sc-engine-name">{engine.name}</span>
                                    </span>
                                    {isActive && <span className="sc-active-dot" aria-hidden="true" />}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        );
    }

    const capsuleIconOnly = Boolean(state.settings.floatingSwitcherCapsuleIconOnly);

    return (
        <div
            className={`sc-capsule${collapsed ? ' is-collapsed' : ''}${capsuleIconOnly ? ' is-icon-only' : ''}`}
            data-mode="capsule"
            role="region"
            aria-label={tr('switcherRegionAria')}
        >
            {collapsed ? (
                <button
                    type="button"
                    className="sc-capsule-expand"
                    data-action="toggle-collapse"
                    title={tr('switcherExpand')}
                    aria-label={tr('switcherExpand')}
                    onClick={() => setCollapsed(false)}
                >
                    <SvgIcon d={ICONS.search} size={18} />
                </button>
            ) : (
                <>
                    <div className="sc-capsule-engines">
                        {enabled.map((engine, idx) => {
                            const isActive = engine === match.engine;
                            return (
                                <button
                                    key={`${engine.url}-${idx}`}
                                    type="button"
                                    className={`sc-engine-btn${isActive ? ' is-active' : ''}`}
                                    data-engine-name={engine.name}
                                    title={engine.name}
                                    aria-label={engine.name}
                                    aria-current={isActive ? 'true' : undefined}
                                    onClick={e => { if (!isActive) navigateToEngine(engine, e.metaKey || e.ctrlKey); }}
                                    onAuxClick={e => { if (e.button === 1 && !isActive) { e.preventDefault(); navigateToEngine(engine, true); } }}
                                >
                                    <EngineIcon engine={engine} />
                                    {!capsuleIconOnly && <span className="sc-engine-name">{engine.name}</span>}
                                </button>
                            );
                        })}
                    </div>
                    <span className="sc-divider" aria-hidden="true" />
                    <div className="sc-actions">
                        <button
                            type="button"
                            className="sc-icon-btn"
                            data-action="toggle-collapse"
                            title={tr('switcherCollapse')}
                            aria-label={tr('switcherCollapse')}
                            onClick={e => { e.stopPropagation(); setCollapsed(true); }}
                        >
                            <SvgIcon d={ICONS.collapse} />
                        </button>
                        <button
                            type="button"
                            className="sc-icon-btn"
                            data-action="toggle-mode"
                            title={tr('switcherToDock')}
                            aria-label={tr('switcherToDock')}
                            onClick={e => { e.stopPropagation(); void toggleMode(); }}
                        >
                            <SvgIcon d={ICONS.toDock} />
                        </button>
                        <button
                            type="button"
                            className="sc-icon-btn"
                            data-action="dismiss"
                            title={tr('switcherDismiss')}
                            aria-label={tr('switcherDismiss')}
                            onClick={e => { e.stopPropagation(); setDismissed(true); }}
                        >
                            <SvgIcon d={ICONS.close} />
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
