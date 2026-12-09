import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SearchConfig, type SearchEngine, type SearchState } from '../../lib/config';
import { resolveLocale, t } from '../../lib/i18n';

interface SelectionSnapshot {
    text: string;
    anchorX: number;
    top: number;
    bottom: number;
}

const MAX_SELECTION_LENGTH = 500;

function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return true;
    return target instanceof HTMLElement && target.isContentEditable;
}

async function copyText(text: string): Promise<boolean> {
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {}
    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.cssText = 'position: fixed; opacity: 0; pointer-events: none;';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
    } catch {
        return false;
    }
}

function EngineIcon({ engine }: { engine: SearchEngine }) {
    const [failed, setFailed] = useState(false);
    const url = SearchConfig.faviconUrl(engine);
    const fallback = (engine.name || '?').trim().slice(0, 1).toUpperCase();

    return (
        <span className="sc-sel-icon" aria-hidden="true">
            {url && !failed ? (
                <img
                    src={url}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed(true)}
                />
            ) : (
                <span className="sc-sel-fallback">{fallback}</span>
            )}
        </span>
    );
}

export default function SelectionToolbarApp({ hostElement }: { hostElement: HTMLElement }) {
    const [state, setState] = useState<SearchState | null>(null);
    const [selection, setSelection] = useState<SelectionSnapshot | null>(null);
    const [position, setPosition] = useState<{ left: number; top: number }>({ left: -9999, top: -9999 });
    const [copied, setCopied] = useState(false);
    const barRef = useRef<HTMLDivElement>(null);
    const copyTimerRef = useRef<number | null>(null);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                const next = await SearchConfig.read();
                if (active) setState(next);
            } catch (error) {
                console.error('划词悬浮工具栏初始化失败:', error);
            }
        };
        void load();

        const onStorageChanged = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, namespace: string) => {
            if (namespace === 'sync' && (changes.searchEngines || changes.settings)) {
                void load();
            }
        };
        browser.storage.onChanged.addListener(onStorageChanged);

        return () => {
            active = false;
            browser.storage.onChanged.removeListener(onStorageChanged);
        };
    }, []);

    useEffect(() => {
        const disabled = !state?.settings.selectionToolbarEnabled ||
            SearchConfig.isDomainDisabled(window.location.href, state.settings.selectionDisabledDomains);
        if (disabled) {
            setSelection(null);
            return;
        }

        const requireAlt = state.settings.selectionTriggerMode === 'alt';
        let checkTimer: number | null = null;

        const clearSelectionBar = () => {
            if (copyTimerRef.current !== null) {
                window.clearTimeout(copyTimerRef.current);
                copyTimerRef.current = null;
            }
            setCopied(false);
            setSelection(null);
        };

        const readCurrentSelection = (eventTarget: EventTarget | null) => {
            if (isEditableTarget(eventTarget)) {
                clearSelectionBar();
                return;
            }
            const sel = window.getSelection();
            if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
                clearSelectionBar();
                return;
            }
            const text = sel.toString().trim();
            if (!text || text.length > MAX_SELECTION_LENGTH) {
                clearSelectionBar();
                return;
            }
            const range = sel.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            if (!rect || (rect.width === 0 && rect.height === 0)) {
                clearSelectionBar();
                return;
            }
            setCopied(false);
            setSelection({
                text,
                anchorX: rect.left + rect.width / 2,
                top: rect.top,
                bottom: rect.bottom
            });
        };

        const onMouseUp = (event: MouseEvent) => {
            if (event.button !== 0) return;
            if (event.composedPath().includes(hostElement)) return;
            if (requireAlt && !event.altKey) {
                clearSelectionBar();
                return;
            }
            if (checkTimer !== null) window.clearTimeout(checkTimer);
            checkTimer = window.setTimeout(() => readCurrentSelection(event.target), 15);
        };

        const onKeyUp = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                clearSelectionBar();
                return;
            }
            if (event.composedPath().includes(hostElement)) return;
            if (requireAlt && event.key === 'Alt') {
                if (checkTimer !== null) window.clearTimeout(checkTimer);
                checkTimer = window.setTimeout(() => readCurrentSelection(document.activeElement), 15);
                return;
            }
            if (!event.shiftKey) return;
            if (requireAlt && !event.altKey) {
                clearSelectionBar();
                return;
            }
            if (checkTimer !== null) window.clearTimeout(checkTimer);
            checkTimer = window.setTimeout(() => readCurrentSelection(event.target), 15);
        };

        const onMouseDown = (event: MouseEvent) => {
            if (event.composedPath().includes(hostElement)) return;
            clearSelectionBar();
        };

        const onScroll = () => clearSelectionBar();

        document.addEventListener('mouseup', onMouseUp, true);
        document.addEventListener('keyup', onKeyUp, true);
        document.addEventListener('mousedown', onMouseDown, true);
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onScroll);

        return () => {
            if (checkTimer !== null) window.clearTimeout(checkTimer);
            document.removeEventListener('mouseup', onMouseUp, true);
            document.removeEventListener('keyup', onKeyUp, true);
            document.removeEventListener('mousedown', onMouseDown, true);
            window.removeEventListener('scroll', onScroll, true);
            window.removeEventListener('resize', onScroll);
        };
    }, [
        state?.settings.selectionToolbarEnabled,
        state?.settings.selectionTriggerMode,
        state?.settings.selectionDisabledDomains,
        hostElement
    ]);

    useLayoutEffect(() => {
        if (!selection || !barRef.current) return;
        const barRect = barRef.current.getBoundingClientRect();
        const margin = 12;
        const gap = 10;
        const left = Math.min(
            Math.max(selection.anchorX - barRect.width / 2, margin),
            Math.max(margin, window.innerWidth - barRect.width - margin)
        );
        const fitsAbove = selection.top >= barRect.height + gap + 6;
        const top = fitsAbove
            ? selection.top - barRect.height - gap
            : Math.min(selection.bottom + gap, Math.max(margin, window.innerHeight - barRect.height - margin));
        setPosition({ left, top });
    }, [selection, copied, state]);

    if (!state || !state.settings.selectionToolbarEnabled || !selection) return null;
    if (SearchConfig.isDomainDisabled(window.location.href, state.settings.selectionDisabledDomains)) return null;

    const locale = resolveLocale(state.settings.language);
    const tr = (key: Parameters<typeof t>[1], params?: Record<string, string | number>) => t(locale, key, params);

    const enabledEngines = state.searchEngines.filter(e => e && e.enabled && e.name && e.url);
    const showCopy = state.settings.selectionCopyEnabled;
    const siteEngine = state.settings.selectionSiteSearchEnabled
        ? SearchConfig.resolveSiteSearchEngine(state.searchEngines, state.settings.selectionSiteSearchEngine)
        : null;
    const siteHost = window.location.hostname.toLowerCase().replace(/^www\./, '');
    const showSiteSearch = Boolean(siteEngine && siteHost && ['http:', 'https:'].includes(window.location.protocol));
    const hasActions = showCopy || showSiteSearch;

    if (!hasActions && !enabledEngines.length) return null;

    const handleCopy = async () => {
        const ok = await copyText(selection.text);
        if (!ok) return;
        setCopied(true);
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => {
            setCopied(false);
            setSelection(null);
        }, 900);
    };

    const handleSiteSearch = () => {
        if (!siteEngine) return;
        try {
            const url = SearchConfig.siteSearchUrl(siteEngine, window.location.href, selection.text);
            if (url) window.open(url, '_blank', 'noopener,noreferrer');
        } catch {}
        setSelection(null);
    };

    const handleSearch = (engine: SearchEngine) => {
        try {
            const url = SearchConfig.searchUrl(engine, selection.text);
            window.open(url, '_blank', 'noopener,noreferrer');
        } catch {}
        setSelection(null);
    };

    const handleDisableCurrentSite = async () => {
        const domain = SearchConfig.normalizeDomain(window.location.href);
        if (!domain) return;
        const nextDomains = SearchConfig.normalizeDomainList([
            ...state.settings.selectionDisabledDomains,
            domain
        ]);
        const nextSettings = { ...state.settings, selectionDisabledDomains: nextDomains };
        setState({ ...state, settings: nextSettings });
        setSelection(null);
        try {
            await browser.storage.sync.set({ settings: nextSettings });
        } catch (error) {
            console.error('保存划词黑名单失败:', error);
        }
    };

    const actionsNode = hasActions ? (
        <div className="sc-sel-actions">
            {showCopy && (
                <button
                    type="button"
                    className={`sc-sel-btn${copied ? ' is-copied' : ''}`}
                    data-action="copy"
                    title={copied ? tr('actionCopied') : tr('actionCopy')}
                    aria-label={copied ? tr('actionCopied') : tr('actionCopyAria')}
                    onClick={() => void handleCopy()}
                >
                    <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        {copied ? (
                            <path d="M20 6L9 17l-5-5" />
                        ) : (
                            <>
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                            </>
                        )}
                    </svg>
                </button>
            )}
            {showSiteSearch && siteEngine && (
                <button
                    type="button"
                    className="sc-sel-btn"
                    data-action="site-search"
                    title={tr('actionSiteSearchTitle', { engine: siteEngine.name, host: siteHost })}
                    aria-label={tr('actionSiteSearchAria', { engine: siteEngine.name })}
                    onClick={handleSiteSearch}
                >
                    <svg viewBox="0 0 24 24" width={15} height={15} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="8" />
                        <path d="M21 21l-4.35-4.35" />
                        <path d="M3 11h16" />
                        <path d="M11 3a12.5 12.5 0 0 1 0 16" />
                        <path d="M11 3a12.5 12.5 0 0 0 0 16" />
                    </svg>
                </button>
            )}
        </div>
    ) : null;

    const enginesNode = enabledEngines.length > 0 ? (
        <div className="sc-sel-engines">
            {enabledEngines.map((engine, index) => (
                <button
                    key={`${engine.url}-${index}`}
                    type="button"
                    className="sc-sel-btn"
                    title={tr('actionSearchTitle', { engine: engine.name })}
                    aria-label={tr('actionSearchTitle', { engine: engine.name })}
                    onClick={() => handleSearch(engine)}
                >
                    <EngineIcon engine={engine} />
                </button>
            ))}
        </div>
    ) : null;

    const dividerNode = hasActions && enabledEngines.length > 0 ? <span className="sc-sel-divider" aria-hidden="true" /> : null;
    const actionsAfter = state.settings.selectionActionsPosition === 'after';
    const canDisableSite = Boolean(
        state.settings.selectionDisableSiteButtonEnabled &&
        siteHost &&
        ['http:', 'https:'].includes(window.location.protocol)
    );

    return (
        <div
            ref={barRef}
            className="sc-sel-bar"
            role="toolbar"
            aria-label={tr('selectionRegionAria')}
            style={{ left: `${position.left}px`, top: `${position.top}px` }}
            onMouseDown={e => e.preventDefault()}
        >
            {actionsAfter ? (
                <>
                    {enginesNode}
                    {dividerNode}
                    {actionsNode}
                </>
            ) : (
                <>
                    {actionsNode}
                    {dividerNode}
                    {enginesNode}
                </>
            )}
            {canDisableSite && (
                <>
                    <span className="sc-sel-divider" aria-hidden="true" />
                    <button
                        type="button"
                        className="sc-sel-btn sc-sel-btn-muted"
                        data-action="disable-site"
                        title={tr('actionDisableSiteTitle', { host: siteHost })}
                        aria-label={tr('actionDisableSiteTitle', { host: siteHost })}
                        onClick={() => void handleDisableCurrentSite()}
                    >
                        <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M5.64 5.64l12.72 12.72" />
                        </svg>
                    </button>
                </>
            )}
        </div>
    );
}
