import { useEffect, useMemo, useRef, useState } from 'react';
import { SearchCatalog, type CatalogEngine } from '../../lib/catalog';
import {
    SearchConfig,
    type EngineValidationError,
    type SearchEngine,
    type SearchSettings,
    type SelectionActionsPosition,
    type SelectionTriggerMode,
    type SwitcherMode
} from '../../lib/config';
import {
    STORE_URLS,
    collectBrowserDiagnostics,
    submitEngineRecommendation,
    submitFeedback,
    type FeedbackType
} from '../../lib/feedback';
import { resolveLocale, t, type I18nKey, type LanguagePreference } from '../../lib/i18n';

type StatusType = '' | 'dirty' | 'success' | 'error';
type NavSection = 'engines' | 'general' | 'selection' | 'data' | 'feedback';

interface DropTarget {
    index: number;
    position: 'before' | 'after';
}

interface ShortcutInfo {
    name: 'switch-pre' | 'switch-next';
    shortcut: string;
}

const ALL_CATEGORY = '__ALL__';

function EngineFavicon({ name, url }: { name: string; url: string }) {
    const [failed, setFailed] = useState(false);
    const faviconUrl = SearchConfig.faviconUrl({ url });

    useEffect(() => {
        setFailed(false);
    }, [faviconUrl]);

    const fallback = (name || '?').trim().slice(0, 1).toUpperCase();
    return (
        <span className="engine-favicon" aria-hidden="true">
            {faviconUrl && !failed ? (
                <img
                    src={faviconUrl}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed(true)}
                />
            ) : (
                <span className="engine-favicon-fallback">{fallback}</span>
            )}
        </span>
    );
}

function CopyIcon({ size = 14 }: { size?: number }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
    );
}

function SiteSearchIcon({ size = 14 }: { size?: number }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
            <path d="M3 11h16" />
            <path d="M11 3a12.5 12.5 0 0 1 0 16" />
            <path d="M11 3a12.5 12.5 0 0 0 0 16" />
        </svg>
    );
}

function DisableIcon({ size = 14 }: { size?: number }) {
    return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M5.64 5.64l12.72 12.72" />
        </svg>
    );
}

function NavIcon({ section }: { section: NavSection }) {
    if (section === 'engines') {
        return (
            <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.35-4.35" />
            </svg>
        );
    }
    if (section === 'general') {
        return (
            <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
            </svg>
        );
    }
    if (section === 'selection') {
        return (
            <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
        );
    }
    if (section === 'feedback') {
        return (
            <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
        );
    }
    return (
        <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
    );
}

export default function OptionsApp() {
    const [activeSection, setActiveSection] = useState<NavSection>('engines');
    const [searchEngines, setSearchEngines] = useState<SearchEngine[]>([]);
    const [settings, setSettings] = useState<SearchSettings>(() => SearchConfig.defaultSettings());
    const [savedSnapshot, setSavedSnapshot] = useState('');
    const [loaded, setLoaded] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);
    const [status, setStatus] = useState<{ message: string; type: StatusType }>(() => ({
        message: t(resolveLocale('auto'), 'statusLoading'),
        type: ''
    }));
    const [invalidIndex, setInvalidIndex] = useState<number | null>(null);
    const [dragIndex, setDragIndex] = useState<number | null>(null);
    const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
    const [shortcuts, setShortcuts] = useState<ShortcutInfo[]>([
        { name: 'switch-pre', shortcut: '' },
        { name: 'switch-next', shortcut: '' }
    ]);

    // Catalog dialog state
    const [catalogEngines, setCatalogEngines] = useState<CatalogEngine[]>([]);
    const [catalogSelection, setCatalogSelection] = useState<Set<string>>(() => new Set());
    const [catalogCategory, setCatalogCategory] = useState(ALL_CATEGORY);
    const [catalogQuery, setCatalogQuery] = useState('');
    const [catalogStatus, setCatalogStatus] = useState('');
    const [catalogLoading, setCatalogLoading] = useState(false);
    const [catalogView, setCatalogView] = useState<'browse' | 'submit'>('browse');
    const [suggestName, setSuggestName] = useState('');
    const [suggestUrl, setSuggestUrl] = useState('');
    const [suggestCategory, setSuggestCategory] = useState('通用搜索');
    const [suggestNote, setSuggestNote] = useState('');
    const [suggestEmail, setSuggestEmail] = useState('');
    const [suggestSubmitting, setSuggestSubmitting] = useState(false);
    const [suggestResult, setSuggestResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [domainDraft, setDomainDraft] = useState('');
    const [domainError, setDomainError] = useState('');
    const [promptCopied, setPromptCopied] = useState(false);

    // Feedback form state
    const [feedbackType, setFeedbackType] = useState<FeedbackType>('bug');
    const [feedbackMessage, setFeedbackMessage] = useState('');
    const [feedbackEmail, setFeedbackEmail] = useState('');
    const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
    const [feedbackResult, setFeedbackResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const dialogRef = useRef<HTMLDialogElement>(null);
    const catalogQueryRef = useRef<HTMLInputElement>(null);
    const catalogListRef = useRef<HTMLDivElement>(null);
    const importFileRef = useRef<HTMLInputElement>(null);
    const debounceTimerRef = useRef<number | null>(null);
    const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
    const latestDraftRef = useRef<{ searchEngines: SearchEngine[]; settings: SearchSettings }>({
        searchEngines: [],
        settings: SearchConfig.defaultSettings()
    });
    const version = browser.runtime.getManifest().version;
    const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

    const locale = resolveLocale(settings.language);
    const tr = (key: I18nKey, params?: Record<string, string | number>) => t(locale, key, params);

    latestDraftRef.current = { searchEngines, settings };

    useEffect(() => {
        document.title = t(locale, 'settingsTitle');
        document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
    }, [locale]);

    const currentSnapshot = useMemo(
        () => JSON.stringify({ searchEngines, settings }),
        [searchEngines, settings]
    );
    const dirty = loaded && currentSnapshot !== savedSnapshot;

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const state = await SearchConfig.read();
                if (!active) return;
                const initLocale = resolveLocale(state.settings.language);
                setSearchEngines(state.searchEngines);
                setSettings(state.settings);
                setSavedSnapshot(JSON.stringify({ searchEngines: state.searchEngines, settings: state.settings }));
                setLoaded(true);
                setStatus({ message: t(initLocale, 'statusSaved'), type: 'success' });
            } catch (error) {
                if (active) {
                    setStatus({
                        message: t(resolveLocale('auto'), 'statusReadError', { error: (error as Error).message }),
                        type: 'error'
                    });
                }
            }
        })();

        void browser.commands.getAll().then(cmds => {
            if (!active) return;
            const byName = new Map(cmds.map(c => [c.name, c.shortcut || '']));
            setShortcuts([
                { name: 'switch-pre', shortcut: byName.get('switch-pre') || '' },
                { name: 'switch-next', shortcut: byName.get('switch-next') || '' }
            ]);
        }).catch(() => {});

        return () => {
            active = false;
            if (debounceTimerRef.current !== null) window.clearTimeout(debounceTimerRef.current);
        };
    }, []);

    useEffect(() => {
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            if (!dirty) return;
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [dirty]);

    const saveRef = useRef<() => Promise<void>>(async () => {});

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
                event.preventDefault();
                void saveRef.current();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const enqueueSave = (
        nextEngines: SearchEngine[],
        nextSettings: SearchSettings,
        options: { strictValidation?: boolean; successMessage?: string } = {}
    ) => {
        const nextLocale = resolveLocale(nextSettings.language);
        const { strictValidation = false, successMessage = t(nextLocale, 'statusSaved') } = options;
        let validated: SearchEngine[];
        try {
            validated = SearchConfig.validate(nextEngines);
        } catch (error) {
            const validationError = error as EngineValidationError;
            if (strictValidation) {
                showValidationError(validationError);
            } else {
                setStatus({
                    message: t(nextLocale, 'statusPendingValidation', { error: validationError.message }),
                    type: 'dirty'
                });
                if (Number.isInteger(validationError.engineIndex)) {
                    setInvalidIndex(validationError.engineIndex!);
                }
            }
            return;
        }

        setInvalidIndex(null);
        setSaveFailed(false);
        setSaving(true);
        setStatus({ message: t(nextLocale, 'statusSaving'), type: '' });

        saveQueueRef.current = saveQueueRef.current.then(async () => {
            try {
                await browser.storage.sync.set({ searchEngines: validated, settings: nextSettings });
                setSavedSnapshot(JSON.stringify({ searchEngines: validated, settings: nextSettings }));
                try {
                    const response = await browser.runtime.sendMessage({ action: 'refreshContextMenus' }) as { success?: boolean; error?: string } | undefined;
                    if (!response?.success) throw new Error(response?.error || 'Background did not respond');
                    setStatus({ message: successMessage, type: 'success' });
                } catch (error) {
                    setSaveFailed(true);
                    setStatus({
                        message: t(nextLocale, 'statusMenuError', { error: (error as Error).message }),
                        type: 'error'
                    });
                }
            } catch (error) {
                setSaveFailed(true);
                setStatus({
                    message: t(nextLocale, 'statusSaveFailed', { error: (error as Error).message }),
                    type: 'error'
                });
            } finally {
                setSaving(false);
            }
        });
    };

    const scheduleSave = (nextEngines: SearchEngine[], nextSettings: SearchSettings) => {
        if (debounceTimerRef.current !== null) window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = window.setTimeout(() => {
            debounceTimerRef.current = null;
            enqueueSave(nextEngines, nextSettings);
        }, 400);
    };

    const flushSave = (strictValidation = false) => {
        if (debounceTimerRef.current !== null) {
            window.clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
        const { searchEngines: latestEngines, settings: latestSettings } = latestDraftRef.current;
        enqueueSave(latestEngines, latestSettings, { strictValidation });
    };

    const enabledEngines = searchEngines.filter(e => e.name.trim() && e.url.trim() && e.enabled);
    const enabledCount = enabledEngines.length;

    const updateEngine = (index: number, patch: Partial<SearchEngine>, immediate = false) => {
        const next = searchEngines.map((engine, i) => (i === index ? { ...engine, ...patch } : engine));
        setSearchEngines(next);
        if (invalidIndex === index) setInvalidIndex(null);
        if (immediate) {
            if (debounceTimerRef.current !== null) {
                window.clearTimeout(debounceTimerRef.current);
                debounceTimerRef.current = null;
            }
            enqueueSave(next, settings);
        } else {
            setStatus({ message: tr('statusEditing'), type: 'dirty' });
            scheduleSave(next, settings);
        }
    };

    const removeEngine = (index: number) => {
        const next = searchEngines.filter((_, i) => i !== index);
        setSearchEngines(next);
        setInvalidIndex(null);
        enqueueSave(next, settings);
    };

    const moveEngine = (from: number, to: number) => {
        if (from === to || from < 0 || to < 0 || from >= searchEngines.length || to >= searchEngines.length) return;
        const next = [...searchEngines];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        setSearchEngines(next);
        enqueueSave(next, settings);
        setTimeout(() => {
            (document.querySelectorAll('.drag-handle')[to] as HTMLElement | undefined)?.focus();
        }, 0);
    };

    const updateSetting = <K extends keyof SearchSettings>(key: K, value: SearchSettings[K]) => {
        const next = { ...settings, [key]: value };
        setSettings(next);
        enqueueSave(searchEngines, next);
    };

    const addDisabledDomain = () => {
        const normalized = SearchConfig.normalizeDomain(domainDraft);
        if (!normalized) {
            setDomainError(tr('domainInvalid'));
            return;
        }
        if (settings.selectionDisabledDomains.includes(normalized)) {
            setDomainError(tr('domainDuplicate'));
            return;
        }
        setDomainDraft('');
        setDomainError('');
        updateSetting('selectionDisabledDomains', [...settings.selectionDisabledDomains, normalized]);
    };

    const removeDisabledDomain = (domain: string) => {
        updateSetting(
            'selectionDisabledDomains',
            settings.selectionDisabledDomains.filter(item => item !== domain)
        );
    };

    const loadCatalog = async () => {
        if (catalogLoading) return;
        setCatalogLoading(true);
        setCatalogStatus(tr('catalogLoading'));
        try {
            const result = await SearchCatalog.load({ locale });
            setCatalogEngines(result.engines);
            const validIds = new Set(result.engines.map(e => e.id));
            setCatalogSelection(prev => new Set([...prev].filter(id => validIds.has(id))));
            const categories = [ALL_CATEGORY, ...result.engines.map(e => e.category)];
            if (!categories.includes(catalogCategory)) setCatalogCategory(ALL_CATEGORY);
            const messages = {
                online: tr('catalogOnline'),
                cache: tr('catalogCache'),
                builtin: tr('catalogBuiltin')
            };
            setCatalogStatus(messages[result.source]);
        } catch (error) {
            setCatalogStatus(tr('catalogLoadError', { error: (error as Error).message }));
        } finally {
            setCatalogLoading(false);
        }
    };

    const openCatalog = () => {
        if (!loaded) return;
        setCatalogSelection(new Set());
        setCatalogCategory(ALL_CATEGORY);
        setCatalogQuery('');
        setCatalogView('browse');
        setSuggestResult(null);
        dialogRef.current?.showModal();
        catalogQueryRef.current?.focus();
        void loadCatalog();
    };

    const SUGGEST_CATEGORIES: Array<[string, string]> = [
        ['通用搜索', 'General'],
        ['AI 搜索', 'AI Search'],
        ['开发', 'Dev'],
        ['社区内容', 'Community'],
        ['视频', 'Video'],
        ['百科学术', 'Knowledge'],
        ['购物', 'Shopping'],
        ['翻译', 'Translate'],
        ['其他', 'Other']
    ];

    const handleSubmitEngine = async (event: React.FormEvent) => {
        event.preventDefault();
        if (suggestSubmitting) return;
        try {
            SearchConfig.validate([{ name: suggestName, url: suggestUrl, enabled: true }]);
        } catch (error) {
            setSuggestResult({ type: 'error', text: (error as Error).message });
            return;
        }
        const email = suggestEmail.trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setSuggestResult({ type: 'error', text: tr('feedbackErrorEmail') });
            return;
        }
        const catPair = SUGGEST_CATEGORIES.find(([zh]) => zh === suggestCategory) ?? ['其他', 'Other'];
        setSuggestSubmitting(true);
        setSuggestResult(null);
        try {
            const res = await submitEngineRecommendation({
                name: suggestName.trim(),
                url: suggestUrl.trim(),
                category: catPair[0],
                category_en: catPair[1],
                note: suggestNote.trim(),
                email
            });
            if (res.success) {
                setSuggestName('');
                setSuggestUrl('');
                setSuggestNote('');
                setSuggestResult({ type: 'success', text: tr('suggestSuccess') });
            } else if (res.code === 'ALREADY_EXISTS') {
                setSuggestResult({ type: 'error', text: tr('suggestAlreadyExists') });
            } else if (res.code === 'ALREADY_PENDING') {
                setSuggestResult({ type: 'error', text: tr('suggestAlreadyPending') });
            } else if (res.code === 'RATE_LIMITED') {
                setSuggestResult({ type: 'error', text: tr('suggestRateLimited') });
            } else {
                setSuggestResult({ type: 'error', text: tr('suggestFailed', { error: res.error || 'Unknown error' }) });
            }
        } catch (error) {
            setSuggestResult({ type: 'error', text: tr('suggestFailed', { error: (error as Error).message }) });
        } finally {
            setSuggestSubmitting(false);
        }
    };

    const existingUrlKeys = useMemo(
        () => new Set(searchEngines.map(e => SearchCatalog.urlKey(e.url))),
        [searchEngines]
    );

    const catalogCategories = useMemo(
        () => [ALL_CATEGORY, ...new Set(catalogEngines.map(e => e.category))],
        [catalogEngines]
    );

    const matchedCatalog = useMemo(() => {
        const q = catalogQuery.trim().toLocaleLowerCase();
        return catalogEngines.filter(engine => {
            const inCategory = catalogCategory === ALL_CATEGORY || engine.category === catalogCategory;
            if (!inCategory) return false;
            if (!q) return true;
            let host = '';
            try { host = new URL(engine.url).hostname; } catch {}
            return `${engine.name} ${engine.category} ${host}`.toLocaleLowerCase().includes(q);
        });
    }, [catalogEngines, catalogCategory, catalogQuery]);

    const addSelectedEngines = () => {
        if (catalogLoading || !loaded) return;
        const selected = catalogEngines.filter(e => catalogSelection.has(e.id) && !existingUrlKeys.has(SearchCatalog.urlKey(e.url)));
        if (!selected.length) return;
        const next = [
            ...searchEngines,
            ...selected.map(e => ({ name: e.name, url: e.url, enabled: true, builtin: false }))
        ];
        const firstNewIndex = searchEngines.length;
        setSearchEngines(next);
        setActiveSection('engines');
        dialogRef.current?.close();
        enqueueSave(next, settings, { successMessage: tr('statusAddedEngines', { count: selected.length }) });
        setTimeout(() => {
            (document.querySelectorAll('.engine-row')[firstNewIndex]?.querySelector('.engine-input') as HTMLElement | undefined)?.focus();
        }, 0);
    };

    const addManualSearch = () => {
        if (!loaded) return;
        const next = [...searchEngines, { name: '', url: '', enabled: true, builtin: false }];
        setSearchEngines(next);
        setActiveSection('engines');
        dialogRef.current?.close();
        setStatus({ message: tr('statusFillManual'), type: 'dirty' });
        setTimeout(() => {
            const input = document.querySelector('#engineList .engine-row:last-child [data-field="name"]') as HTMLElement | null;
            input?.focus();
            input?.scrollIntoView({ block: 'nearest' });
        }, 0);
    };

    const showValidationError = (error: EngineValidationError) => {
        setStatus({ message: error.message, type: 'error' });
        if (Number.isInteger(error.engineIndex)) {
            setActiveSection('engines');
            setInvalidIndex(error.engineIndex!);
            setTimeout(() => {
                (document.querySelectorAll('.engine-row')[error.engineIndex!]?.querySelector('.engine-input') as HTMLElement | undefined)?.focus();
            }, 0);
        }
    };

    saveRef.current = async () => {
        flushSave(true);
    };

    const backupData = () => {
        try {
            const data = {
                searchEngines: SearchConfig.validate(searchEngines),
                settings,
                timestamp: new Date().toISOString()
            };
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${tr('backupFilenamePrefix')}_${new Date().toISOString().split('T')[0]}.json`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
            showValidationError(error as EngineValidationError);
        }
    };

    const restoreData = async (file: File | undefined) => {
        if (!file || !loaded) return;
        try {
            const data = JSON.parse(await file.text()) as { searchEngines?: unknown; settings?: Record<string, unknown> };
            if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) {
                throw new Error(tr('importMissingSettings'));
            }
            const engines = SearchConfig.validate(data.searchEngines);
            const nextSettings = SearchConfig.defaultSettings();
            for (const key of Object.keys(nextSettings) as Array<keyof SearchSettings>) {
                const rawVal = data.settings[key];
                if (rawVal === undefined) continue;
                if (key === 'language') {
                    if (rawVal !== 'auto' && rawVal !== 'zh' && rawVal !== 'en') {
                        throw new Error(tr('importInvalidSettings'));
                    }
                    nextSettings.language = rawVal as LanguagePreference;
                } else if (key === 'floatingSwitcherMode') {
                    if (rawVal !== 'dock' && rawVal !== 'capsule') {
                        throw new Error(tr('importInvalidSettings'));
                    }
                    nextSettings.floatingSwitcherMode = rawVal as SwitcherMode;
                } else if (key === 'selectionSiteSearchEngine') {
                    if (typeof rawVal !== 'string' || !rawVal.trim()) {
                        throw new Error(tr('importInvalidSettings'));
                    }
                    nextSettings.selectionSiteSearchEngine = rawVal.trim();
                } else if (key === 'selectionActionsPosition') {
                    if (rawVal !== 'before' && rawVal !== 'after') {
                        throw new Error(tr('importInvalidSettings'));
                    }
                    nextSettings.selectionActionsPosition = rawVal as SelectionActionsPosition;
                } else if (key === 'selectionTriggerMode') {
                    if (rawVal !== 'auto' && rawVal !== 'alt') {
                        throw new Error(tr('importInvalidSettings'));
                    }
                    nextSettings.selectionTriggerMode = rawVal as SelectionTriggerMode;
                } else if (key === 'selectionDisabledDomains') {
                    if (!Array.isArray(rawVal) || !rawVal.every(item => typeof item === 'string')) {
                        throw new Error(tr('importInvalidSettings'));
                    }
                    nextSettings.selectionDisabledDomains = SearchConfig.normalizeDomainList(rawVal);
                } else {
                    if (typeof rawVal !== 'boolean') {
                        throw new Error(tr('importInvalidSettings'));
                    }
                    (nextSettings as unknown as Record<string, unknown>)[key] = rawVal;
                }
            }
            setSearchEngines(engines);
            setSettings(nextSettings);
            setInvalidIndex(null);
            enqueueSave(engines, nextSettings, { successMessage: t(resolveLocale(nextSettings.language), 'statusImported') });
        } catch (error) {
            setStatus({ message: tr('statusImportFailed', { error: (error as Error).message }), type: 'error' });
        }
    };

    const copyAiPrompt = async () => {
        const text = tr('aiHelperPrompt');
        let ok = false;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                ok = true;
            }
        } catch {}
        if (!ok) {
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.cssText = 'position: fixed; opacity: 0; pointer-events: none;';
                document.body.appendChild(ta);
                ta.select();
                ok = document.execCommand('copy');
                document.body.removeChild(ta);
            } catch {}
        }
        if (ok) {
            setPromptCopied(true);
            window.setTimeout(() => setPromptCopied(false), 1800);
        }
    };

    const navItems: Array<{ id: NavSection; label: string; badge?: string }> = [
        { id: 'engines', label: tr('navEngines'), badge: loaded ? String(enabledCount) : undefined },
        { id: 'general', label: tr('navGeneral') },
        { id: 'selection', label: tr('navSelection'), badge: settings.selectionToolbarEnabled ? tr('badgeOn') : tr('badgeOff') },
        { id: 'data', label: tr('navData') },
        { id: 'feedback', label: tr('navFeedback') }
    ];

    const diagnostics = useMemo(
        () => collectBrowserDiagnostics(version, locale),
        [version, locale]
    );

    const handleSubmitFeedback = async (event: React.FormEvent) => {
        event.preventDefault();
        if (feedbackSubmitting) return;
        const msg = feedbackMessage.trim();
        if (msg.length < 5) {
            setFeedbackResult({ type: 'error', text: tr('feedbackErrorTooShort') });
            return;
        }
        const email = feedbackEmail.trim();
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setFeedbackResult({ type: 'error', text: tr('feedbackErrorEmail') });
            return;
        }
        setFeedbackSubmitting(true);
        setFeedbackResult(null);
        try {
            const res = await submitFeedback({
                type: feedbackType,
                message: msg,
                email,
                ...diagnostics
            });
            if (res.success) {
                setFeedbackMessage('');
                setFeedbackResult({ type: 'success', text: tr('feedbackSuccess') });
            } else {
                setFeedbackResult({ type: 'error', text: tr('feedbackFailed', { error: res.error || 'Unknown error' }) });
            }
        } catch (error) {
            setFeedbackResult({ type: 'error', text: tr('feedbackFailed', { error: (error as Error).message }) });
        } finally {
            setFeedbackSubmitting(false);
        }
    };

    const previewEngines = enabledEngines.slice(0, 4);
    const hasSelectionActions = settings.selectionCopyEnabled || settings.selectionSiteSearchEnabled;

    return (
        <>
            <div className="topbar-wrap">
                <header className="topbar">
                    <a className="brand" href="https://lemontree.one/docs/quicksearch/" target="_blank" rel="noopener noreferrer">
                        <img src="img/icon-48.png" alt="" width={30} height={30} />
                        <span>{tr('appName')}</span>
                        <span className="brand-label">v{version}</span>
                    </a>
                    <div className="topbar-actions">
                        <div className={`autosave-pill${status.type ? ` is-${status.type}` : ''}`} role="status" aria-live="polite">
                            <span className={`status-dot${status.type ? ` ${status.type}` : ''}`} id="statusDot" aria-hidden="true" />
                            <span id="saveStatus">{status.message}</span>
                            {saveFailed && !saving && (
                                <button type="button" className="retry-link" onClick={() => flushSave(true)}>
                                    {tr('retry')}
                                </button>
                            )}
                        </div>
                        <a className="guide-link" href="https://lemontree.one/docs/quicksearch/" target="_blank" rel="noopener noreferrer">
                            {tr('guideLink')}
                        </a>
                    </div>
                </header>
            </div>

            <div className="page">
                <div className="workspace">
                    <aside className="nav-rail" aria-label={tr('settingsTitle')}>
                        <nav className="nav-list">
                            {navItems.map(item => {
                                const active = activeSection === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        className={`nav-item${active ? ' is-active' : ''}`}
                                        aria-current={active ? 'page' : undefined}
                                        onClick={() => setActiveSection(item.id)}
                                    >
                                        <span className="nav-item-left">
                                            <NavIcon section={item.id} />
                                            <span>{item.label}</span>
                                        </span>
                                        {item.badge && <span className="nav-badge">{item.badge}</span>}
                                    </button>
                                );
                            })}
                        </nav>
                        <div className="nav-footer">
                            <span id="version">{`${tr('appName')} · v${version}`}</span>
                            <div className="nav-links">
                                <a href="https://github.com/lemon-codehub/SearchCrutch" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
                                <a href="https://x.com/nodotbtree" target="_blank" rel="noopener noreferrer">{tr('developerLink')}</a>
                            </div>
                        </div>
                    </aside>

                    <main className="content-col">
                        <fieldset id="settingsEditor" disabled={!loaded}>
                            {/* Section 1: Search Engines */}
                            <div className="section-stack" hidden={activeSection !== 'engines'}>
                                <div className="section-intro">
                                    <h1>{tr('enginesHeading')}</h1>
                                    <p>{tr('enginesSubtitle')}</p>
                                </div>
                                <section className="panel" aria-labelledby="enginesTitle">
                                    <div className="panel-heading">
                                        <div>
                                            <h2 id="enginesTitle">
                                                {tr('enginesListTitle')} <span className="count" id="engineCount">{loaded ? tr('enginesEnabledCount', { count: enabledCount }) : '—'}</span>
                                            </h2>
                                        </div>
                                        <div className="heading-actions">
                                            <button type="button" className="button button-outline" onClick={addManualSearch}>
                                                {tr('btnCustom')}
                                            </button>
                                            <button type="button" className="button button-soft" id="addCustomSearch" onClick={openCatalog}>
                                                <span aria-hidden="true">＋</span> {tr('btnAddEngine')}
                                            </button>
                                        </div>
                                    </div>
                                    <div className="list-head" aria-hidden="true">
                                        <span /><span /><span>{tr('colName')}</span><span>{tr('colUrl')}</span><span>{tr('colEnabled')}</span><span />
                                    </div>
                                    <div id="engineList" className="engine-list" aria-label={tr('enginesHeading')}>
                                        {!loaded ? (
                                            <p className="empty-state">{tr('statusLoading')}</p>
                                        ) : !searchEngines.length ? (
                                            <p className="empty-state">{tr('enginesEmpty')}</p>
                                        ) : (
                                            searchEngines.map((engine, index) => {
                                                const isDragging = dragIndex === index;
                                                const dropClass = dropTarget?.index === index
                                                    ? (dropTarget.position === 'before' ? ' drop-before' : ' drop-after')
                                                    : '';
                                                return (
                                                    <div
                                                        key={index}
                                                        className={`engine-row${engine.enabled ? '' : ' is-disabled'}${isDragging ? ' dragging' : ''}${dropClass}`}
                                                        data-index={index}
                                                        onDragOver={e => {
                                                            if (dragIndex === null) return;
                                                            e.preventDefault();
                                                            e.dataTransfer.dropEffect = 'move';
                                                            if (index === dragIndex) {
                                                                setDropTarget(null);
                                                                return;
                                                            }
                                                            const bounds = e.currentTarget.getBoundingClientRect();
                                                            const position = e.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
                                                            setDropTarget({ index, position });
                                                        }}
                                                        onDrop={e => {
                                                            if (dragIndex === null || !loaded) return;
                                                            e.preventDefault();
                                                            const from = dragIndex;
                                                            const bounds = e.currentTarget.getBoundingClientRect();
                                                            const after = e.clientY >= bounds.top + bounds.height / 2;
                                                            const insertion = index + (after ? 1 : 0);
                                                            setDragIndex(null);
                                                            setDropTarget(null);
                                                            moveEngine(from, insertion - (from < insertion ? 1 : 0));
                                                        }}
                                                    >
                                                        <button
                                                            type="button"
                                                            className="icon-button drag-handle"
                                                            draggable
                                                            title={tr('dragHandleTitle')}
                                                            aria-label={tr('dragHandleAria', { n: index + 1 })}
                                                            onKeyDown={e => {
                                                                if (!e.altKey || !loaded) return;
                                                                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                                                                e.preventDefault();
                                                                moveEngine(index, index + (e.key === 'ArrowUp' ? -1 : 1));
                                                            }}
                                                            onDragStart={e => {
                                                                if (!loaded) { e.preventDefault(); return; }
                                                                setDragIndex(index);
                                                                e.dataTransfer.effectAllowed = 'move';
                                                                e.dataTransfer.setData('text/plain', String(index));
                                                                const row = e.currentTarget.closest('.engine-row');
                                                                if (row) e.dataTransfer.setDragImage(row, 20, row.clientHeight / 2);
                                                            }}
                                                            onDragEnd={() => {
                                                                setDragIndex(null);
                                                                setDropTarget(null);
                                                            }}
                                                        >
                                                            <span className="handle-dots" aria-hidden="true" />
                                                        </button>
                                                        <EngineFavicon name={engine.name} url={engine.url} />
                                                        <input
                                                            type="text"
                                                            className="engine-input"
                                                            data-field="name"
                                                            value={engine.name}
                                                            placeholder={tr('inputNamePlaceholder')}
                                                            aria-label={tr('inputNameAria', { n: index + 1 })}
                                                            aria-invalid={invalidIndex === index ? 'true' : undefined}
                                                            spellCheck={false}
                                                            onChange={e => updateEngine(index, { name: e.target.value })}
                                                            onBlur={() => flushSave(false)}
                                                        />
                                                        <input
                                                            type="text"
                                                            className="engine-input"
                                                            data-field="url"
                                                            value={engine.url}
                                                            placeholder={tr('inputUrlPlaceholder')}
                                                            aria-label={tr('inputUrlAria', { n: index + 1 })}
                                                            aria-invalid={invalidIndex === index ? 'true' : undefined}
                                                            spellCheck={false}
                                                            onChange={e => updateEngine(index, { url: e.target.value })}
                                                            onBlur={() => flushSave(false)}
                                                        />
                                                        <label className="toggle">
                                                            <input
                                                                type="checkbox"
                                                                checked={engine.enabled}
                                                                aria-label={tr('toggleEngineAria', { n: index + 1 })}
                                                                onChange={e => updateEngine(index, { enabled: e.target.checked }, true)}
                                                            />
                                                            <span className="toggle-track" />
                                                        </label>
                                                        <button
                                                            type="button"
                                                            className="icon-button remove-engine"
                                                            title={tr('removeEngineTitle')}
                                                            aria-label={tr('removeEngineAria', { n: index + 1 })}
                                                            onClick={() => removeEngine(index)}
                                                        >
                                                            ×
                                                        </button>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                    <div className="list-help">
                                        <span className="hint-icon" aria-hidden="true">i</span>
                                        <div className="list-help-body">
                                            <p>
                                                {tr('enginesHelpLine1Prefix')}<code>%s</code>{tr('enginesHelpLine1Example')}
                                                <span className="example-url">https://www.google.com/search?q=%s</span>
                                                <br />
                                                <span className="secondary-text">{tr('enginesHelpLine2')}</span>
                                            </p>
                                            <details className="ai-helper">
                                                <summary className="ai-helper-summary">{tr('aiHelperToggle')}</summary>
                                                <div className="ai-helper-content">
                                                    <ol className="ai-helper-steps">
                                                        <li>{tr('aiHelperStep1')}</li>
                                                        <li>{tr('aiHelperStep2')}</li>
                                                        <li>{tr('aiHelperStep3')}</li>
                                                    </ol>
                                                    <div className="ai-prompt-box">
                                                        <pre className="ai-prompt-text">{tr('aiHelperPrompt')}</pre>
                                                        <button
                                                            type="button"
                                                            className={`button ${promptCopied ? 'button-soft is-copied' : 'button-outline'} ai-prompt-copy`}
                                                            onClick={() => void copyAiPrompt()}
                                                        >
                                                            {promptCopied ? tr('aiHelperCopied') : tr('aiHelperCopyPrompt')}
                                                        </button>
                                                    </div>
                                                </div>
                                            </details>
                                        </div>
                                    </div>
                                </section>
                            </div>

                            {/* Section 2: General & Interaction */}
                            <div className="section-stack" hidden={activeSection !== 'general'}>
                                <div className="section-intro">
                                    <h1>{tr('generalHeading')}</h1>
                                    <p>{tr('generalSubtitle')}</p>
                                </div>

                                <section className="panel" aria-labelledby="preferencesTitle">
                                    <div className="panel-heading">
                                        <h2 id="preferencesTitle">{tr('basicBehaviorTitle')}</h2>
                                    </div>
                                    <div className="preference preference-inline">
                                        <span className="preference-info">
                                            <label htmlFor="languageSelect"><strong>{tr('prefLanguage')}</strong></label>
                                            <span className="preference-desc">{tr('prefLanguageDesc')}</span>
                                        </span>
                                        <select
                                            id="languageSelect"
                                            className="setting-select setting-select-inline"
                                            value={settings.language}
                                            onChange={e => updateSetting('language', e.target.value as LanguagePreference)}
                                        >
                                            <option value="auto">{tr('langAuto')}</option>
                                            <option value="zh">{tr('langZh')}</option>
                                            <option value="en">{tr('langEn')}</option>
                                        </select>
                                    </div>
                                    <label className="preference" htmlFor="openInNewTab">
                                        <span className="preference-info">
                                            <strong>{tr('prefOpenInNewTab')}</strong>
                                            <span className="preference-desc">{tr('prefOpenInNewTabDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="openInNewTab"
                                                checked={settings.openInNewTab}
                                                onChange={e => updateSetting('openInNewTab', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                    <label className="preference" htmlFor="enableContextMenu">
                                        <span className="preference-info">
                                            <strong>{tr('prefContextMenu')}</strong>
                                            <span className="preference-desc">{tr('prefContextMenuDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="enableContextMenu"
                                                checked={settings.enableContextMenu}
                                                onChange={e => updateSetting('enableContextMenu', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                    <label className="preference" htmlFor="popupSearchBoxEnabled">
                                        <span className="preference-info">
                                            <strong>{tr('prefPopupSearchBox')}</strong>
                                            <span className="preference-desc">{tr('prefPopupSearchBoxDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="popupSearchBoxEnabled"
                                                checked={settings.popupSearchBoxEnabled}
                                                onChange={e => updateSetting('popupSearchBoxEnabled', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                </section>

                                <section className="panel" aria-labelledby="switcherTitle">
                                    <div className="panel-heading">
                                        <div>
                                            <h2 id="switcherTitle">{tr('switcherTitle')}</h2>
                                            <p>{tr('switcherSubtitle')}</p>
                                        </div>
                                    </div>
                                    <label className="preference" htmlFor="floatingSwitcherEnabled">
                                        <span className="preference-info">
                                            <strong>{tr('prefSwitcherEnabled')}</strong>
                                            <span className="preference-desc">{tr('prefSwitcherEnabledDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="floatingSwitcherEnabled"
                                                checked={settings.floatingSwitcherEnabled}
                                                onChange={e => updateSetting('floatingSwitcherEnabled', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                    <div
                                        className={`preference preference-inline${settings.floatingSwitcherEnabled ? '' : ' is-disabled'}`}
                                        id="floatingSwitcherModeRow"
                                    >
                                        <span className="preference-info">
                                            <strong>{tr('prefSwitcherStyle')}</strong>
                                            <span className="preference-desc">{tr('prefSwitcherStyleDesc')}</span>
                                        </span>
                                        <div className="segmented segmented-compact" id="floatingSwitcherMode" role="radiogroup" aria-label={tr('prefSwitcherStyle')}>
                                            {([
                                                ['dock', tr('switcherDock')],
                                                ['capsule', tr('switcherCapsule')]
                                            ] as const).map(([mode, label]) => {
                                                const active = settings.floatingSwitcherMode === mode;
                                                return (
                                                    <button
                                                        key={mode}
                                                        type="button"
                                                        className={`segmented-option${active ? ' is-active' : ''}`}
                                                        role="radio"
                                                        data-mode={mode}
                                                        aria-checked={active}
                                                        disabled={!settings.floatingSwitcherEnabled}
                                                        onClick={() => updateSetting('floatingSwitcherMode', mode)}
                                                    >
                                                        {label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                    <label
                                        className={`preference${settings.floatingSwitcherEnabled ? '' : ' is-disabled'}`}
                                        htmlFor="floatingSwitcherCapsuleIconOnly"
                                    >
                                        <span className="preference-info">
                                            <strong>{tr('prefCapsuleIconOnly')}</strong>
                                            <span className="preference-desc">{tr('prefCapsuleIconOnlyDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="floatingSwitcherCapsuleIconOnly"
                                                checked={settings.floatingSwitcherCapsuleIconOnly}
                                                disabled={!settings.floatingSwitcherEnabled}
                                                onChange={e => updateSetting('floatingSwitcherCapsuleIconOnly', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                </section>

                                <section className="panel" aria-labelledby="shortcutsTitle">
                                    <div className="panel-heading">
                                        <h2 id="shortcutsTitle">{tr('shortcutsTitle')}</h2>
                                    </div>
                                    <div className="shortcut-list">
                                        {shortcuts.map(item => (
                                            <div key={item.name} className="shortcut-row">
                                                <span>{item.name === 'switch-pre' ? tr('shortcutPrev') : tr('shortcutNext')}</span>
                                                <kbd className={`kbd-badge${item.shortcut ? '' : ' is-empty'}`}>
                                                    {item.shortcut || tr('shortcutUnbound')}
                                                </kbd>
                                            </div>
                                        ))}
                                        <div className="shortcut-row">
                                            <span>{tr('shortcutTempNewTab')}</span>
                                            <kbd className="kbd-badge">{isMac ? tr('shortcutTempNewTabMac') : tr('shortcutTempNewTabOther')}</kbd>
                                        </div>
                                        <p className="shortcut-tip">
                                            {tr('shortcutTipPrefix')}<code>chrome://extensions/shortcuts</code>{tr('shortcutTipSuffix')}
                                        </p>
                                    </div>
                                </section>
                            </div>

                            {/* Section 3: Selection Toolbar */}
                            <div className="section-stack" hidden={activeSection !== 'selection'}>
                                <div className="section-intro">
                                    <h1>{tr('selectionHeading')}</h1>
                                    <p>{tr('selectionSubtitle')}</p>
                                </div>

                                <section className="panel" aria-labelledby="selectionBasicTitle">
                                    <div className="panel-heading">
                                        <div>
                                            <h2 id="selectionBasicTitle">{tr('selectionBasicTitle')}</h2>
                                        </div>
                                    </div>
                                    <label className="preference" htmlFor="selectionToolbarEnabled">
                                        <span className="preference-info">
                                            <strong>{tr('prefSelectionEnabled')}</strong>
                                            <span className="preference-desc">{tr('prefSelectionEnabledDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="selectionToolbarEnabled"
                                                checked={settings.selectionToolbarEnabled}
                                                onChange={e => updateSetting('selectionToolbarEnabled', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                    <div className={`preference preference-inline${settings.selectionToolbarEnabled ? '' : ' is-disabled'}`}>
                                        <span className="preference-info">
                                            <strong>{tr('prefTriggerMode')}</strong>
                                            <span className="preference-desc">{tr('prefTriggerModeDesc')}</span>
                                        </span>
                                        <div className="segmented segmented-compact" id="selectionTriggerMode" role="radiogroup" aria-label={tr('prefTriggerMode')}>
                                            {([
                                                ['auto', tr('triggerAuto')],
                                                ['alt', isMac ? tr('triggerAltMac') : tr('triggerAltOther')]
                                            ] as const).map(([mode, label]) => {
                                                const active = settings.selectionTriggerMode === mode;
                                                return (
                                                    <button
                                                        key={mode}
                                                        type="button"
                                                        className={`segmented-option${active ? ' is-active' : ''}`}
                                                        role="radio"
                                                        data-trigger={mode}
                                                        aria-checked={active}
                                                        disabled={!settings.selectionToolbarEnabled}
                                                        onClick={() => updateSetting('selectionTriggerMode', mode)}
                                                    >
                                                        {label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </section>

                                <section className={`panel${settings.selectionToolbarEnabled ? '' : ' is-panel-disabled'}`} aria-labelledby="selectionActionsTitle">
                                    <div className="panel-heading">
                                        <div>
                                            <h2 id="selectionActionsTitle">{tr('selectionActionsTitle')}</h2>
                                            <p>{tr('selectionActionsSubtitle')}</p>
                                        </div>
                                    </div>

                                    {/* Live mini preview */}
                                    <div className="preview-stage" aria-label={tr('selectionActionsSubtitle')}>
                                        <div className="preview-pill">
                                            {settings.selectionActionsPosition === 'before' && hasSelectionActions && (
                                                <>
                                                    <span className="preview-group">
                                                        {settings.selectionCopyEnabled && <span className="preview-icon-btn" title={tr('actionCopy')}><CopyIcon /></span>}
                                                        {settings.selectionSiteSearchEnabled && <span className="preview-icon-btn" title={tr('prefShowSiteSearch')}><SiteSearchIcon /></span>}
                                                    </span>
                                                    {previewEngines.length > 0 && <span className="preview-divider" />}
                                                </>
                                            )}
                                            <span className="preview-group">
                                                {previewEngines.map((engine, i) => (
                                                    <span key={`${engine.url}-${i}`} className="preview-icon-btn" title={engine.name}>
                                                        <EngineFavicon name={engine.name} url={engine.url} />
                                                    </span>
                                                ))}
                                            </span>
                                            {settings.selectionActionsPosition === 'after' && hasSelectionActions && (
                                                <>
                                                    {previewEngines.length > 0 && <span className="preview-divider" />}
                                                    <span className="preview-group">
                                                        {settings.selectionCopyEnabled && <span className="preview-icon-btn" title={tr('actionCopy')}><CopyIcon /></span>}
                                                        {settings.selectionSiteSearchEnabled && <span className="preview-icon-btn" title={tr('prefShowSiteSearch')}><SiteSearchIcon /></span>}
                                                    </span>
                                                </>
                                            )}
                                            {settings.selectionDisableSiteButtonEnabled && (
                                                <>
                                                    <span className="preview-divider" />
                                                    <span className="preview-icon-btn preview-muted" title={tr('prefShowDisableBtn')}><DisableIcon /></span>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <label
                                        className={`preference${settings.selectionToolbarEnabled ? '' : ' is-disabled'}`}
                                        htmlFor="selectionCopyEnabled"
                                    >
                                        <span className="preference-info">
                                            <strong className="preference-title-with-icon">
                                                <span className="action-icon-badge" aria-hidden="true"><CopyIcon /></span>
                                                {tr('prefShowCopy')}
                                            </strong>
                                            <span className="preference-desc">{tr('prefShowCopyDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="selectionCopyEnabled"
                                                checked={settings.selectionCopyEnabled}
                                                disabled={!settings.selectionToolbarEnabled}
                                                onChange={e => updateSetting('selectionCopyEnabled', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                    <label
                                        className={`preference${settings.selectionToolbarEnabled ? '' : ' is-disabled'}`}
                                        htmlFor="selectionSiteSearchEnabled"
                                    >
                                        <span className="preference-info">
                                            <strong className="preference-title-with-icon">
                                                <span className="action-icon-badge" aria-hidden="true"><SiteSearchIcon /></span>
                                                {tr('prefShowSiteSearch')}
                                            </strong>
                                            <span className="preference-desc">{tr('prefShowSiteSearchDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="selectionSiteSearchEnabled"
                                                checked={settings.selectionSiteSearchEnabled}
                                                disabled={!settings.selectionToolbarEnabled}
                                                onChange={e => updateSetting('selectionSiteSearchEnabled', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                    <label
                                        className={`preference${settings.selectionToolbarEnabled ? '' : ' is-disabled'}`}
                                        htmlFor="selectionDisableSiteButtonEnabled"
                                    >
                                        <span className="preference-info">
                                            <strong className="preference-title-with-icon">
                                                <span className="action-icon-badge" aria-hidden="true"><DisableIcon /></span>
                                                {tr('prefShowDisableBtn')}
                                            </strong>
                                            <span className="preference-desc">{tr('prefShowDisableBtnDesc')}</span>
                                        </span>
                                        <span className="toggle">
                                            <input
                                                type="checkbox"
                                                id="selectionDisableSiteButtonEnabled"
                                                checked={settings.selectionDisableSiteButtonEnabled}
                                                disabled={!settings.selectionToolbarEnabled}
                                                onChange={e => updateSetting('selectionDisableSiteButtonEnabled', e.target.checked)}
                                            />
                                            <span className="toggle-track" />
                                        </span>
                                    </label>
                                    <div
                                        className={`preference preference-inline${settings.selectionToolbarEnabled && hasSelectionActions ? '' : ' is-disabled'}`}
                                    >
                                        <span className="preference-info">
                                            <strong>{tr('prefActionsPosition')}</strong>
                                            <span className="preference-desc">{tr('prefActionsPositionDesc')}</span>
                                        </span>
                                        <div className="segmented segmented-compact" id="selectionActionsPosition" role="radiogroup" aria-label={tr('prefActionsPosition')}>
                                            {([
                                                ['before', tr('posBefore')],
                                                ['after', tr('posAfter')]
                                            ] as const).map(([pos, label]) => {
                                                const active = settings.selectionActionsPosition === pos;
                                                const disabled = !settings.selectionToolbarEnabled || !hasSelectionActions;
                                                return (
                                                    <button
                                                        key={pos}
                                                        type="button"
                                                        className={`segmented-option${active ? ' is-active' : ''}`}
                                                        role="radio"
                                                        data-position={pos}
                                                        aria-checked={active}
                                                        disabled={disabled}
                                                        onClick={() => updateSetting('selectionActionsPosition', pos)}
                                                    >
                                                        {label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                    <div
                                        className={`preference preference-inline${settings.selectionToolbarEnabled && settings.selectionSiteSearchEnabled ? '' : ' is-disabled'}`}
                                    >
                                        <span className="preference-info">
                                            <label htmlFor="selectionSiteSearchEngine"><strong>{tr('prefSiteSearchEngine')}</strong></label>
                                            <span className="preference-desc">{tr('prefSiteSearchEngineDesc')}</span>
                                        </span>
                                        <select
                                            id="selectionSiteSearchEngine"
                                            className="setting-select setting-select-inline"
                                            value={
                                                settings.selectionSiteSearchEngine === 'auto' ||
                                                searchEngines.some(e => e.enabled && e.url === settings.selectionSiteSearchEngine)
                                                    ? settings.selectionSiteSearchEngine
                                                    : 'auto'
                                            }
                                            disabled={!settings.selectionToolbarEnabled || !settings.selectionSiteSearchEnabled}
                                            onChange={e => updateSetting('selectionSiteSearchEngine', e.target.value)}
                                        >
                                            <option value="auto">{tr('siteSearchAuto')}</option>
                                            {searchEngines
                                                .filter(e => e.enabled && e.name.trim() && e.url.trim())
                                                .map((engine, idx) => (
                                                    <option key={`${engine.url}-${idx}`} value={engine.url}>
                                                        {engine.name}
                                                    </option>
                                                ))}
                                        </select>
                                    </div>
                                </section>

                                <section className={`panel${settings.selectionToolbarEnabled ? '' : ' is-panel-disabled'}`} aria-labelledby="selectionBlacklistTitle">
                                    <div className="panel-heading">
                                        <div>
                                            <h2 id="selectionBlacklistTitle" className="preference-title-with-icon">
                                                <span className="action-icon-badge" aria-hidden="true"><DisableIcon /></span>
                                                {tr('selectionBlacklistTitle')}
                                            </h2>
                                            <p>{tr('selectionBlacklistSubtitle')}</p>
                                        </div>
                                    </div>
                                    <div className="preference preference-static">
                                        <div className="domain-input-row">
                                            <input
                                                type="text"
                                                id="selectionDomainInput"
                                                className="engine-input"
                                                placeholder={tr('domainInputPlaceholder')}
                                                aria-label={tr('domainInputAria')}
                                                aria-invalid={domainError ? 'true' : undefined}
                                                disabled={!settings.selectionToolbarEnabled}
                                                value={domainDraft}
                                                onChange={e => {
                                                    setDomainDraft(e.target.value);
                                                    if (domainError) setDomainError('');
                                                }}
                                                onKeyDown={e => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        addDisabledDomain();
                                                    }
                                                }}
                                            />
                                            <button
                                                type="button"
                                                className="button button-outline"
                                                disabled={!settings.selectionToolbarEnabled || !domainDraft.trim()}
                                                onClick={addDisabledDomain}
                                            >
                                                {tr('btnAdd')}
                                            </button>
                                        </div>
                                        {domainError && <span className="domain-error">{domainError}</span>}
                                        {settings.selectionDisabledDomains.length > 0 ? (
                                            <div className="domain-chips" id="selectionDisabledDomains">
                                                {settings.selectionDisabledDomains.map(domain => (
                                                    <span key={domain} className="domain-chip">
                                                        <span>{domain}</span>
                                                        <button
                                                            type="button"
                                                            className="domain-chip-remove"
                                                            aria-label={tr('domainRemoveAria', { domain })}
                                                            disabled={!settings.selectionToolbarEnabled}
                                                            onClick={() => removeDisabledDomain(domain)}
                                                        >
                                                            ×
                                                        </button>
                                                    </span>
                                                ))}
                                            </div>
                                        ) : (
                                            <span className="preference-desc">{tr('domainEmpty')}</span>
                                        )}
                                    </div>
                                </section>
                            </div>

                            {/* Section 4: Data & Backup */}
                            <div className="section-stack" hidden={activeSection !== 'data'}>
                                <div className="section-intro">
                                    <h1>{tr('dataHeading')}</h1>
                                    <p>{tr('dataSubtitle')}</p>
                                </div>
                                <section className="panel data-panel" aria-labelledby="dataTitle">
                                    <div>
                                        <h2 id="dataTitle">{tr('dataPanelTitle')}</h2>
                                        <p>{tr('dataPanelDesc')}</p>
                                    </div>
                                    <div className="data-actions">
                                        <button type="button" className="button button-outline" id="backupData" onClick={backupData}>
                                            {tr('btnExport')}
                                        </button>
                                        <button
                                            type="button"
                                            className="button button-outline"
                                            id="restoreData"
                                            onClick={() => {
                                                if (importFileRef.current) {
                                                    importFileRef.current.value = '';
                                                    importFileRef.current.click();
                                                }
                                            }}
                                        >
                                            {tr('btnImport')}
                                        </button>
                                        <input
                                            ref={importFileRef}
                                            type="file"
                                            id="importFile"
                                            accept=".json,application/json"
                                            hidden
                                            onChange={e => void restoreData(e.target.files?.[0])}
                                        />
                                    </div>
                                </section>
                            </div>

                            {/* Section 5: Feedback & Rate */}
                            <div className="section-stack" hidden={activeSection !== 'feedback'}>
                                <div className="section-intro">
                                    <h1>{tr('feedbackHeading')}</h1>
                                    <p>{tr('feedbackSubtitle')}</p>
                                </div>

                                <section className="panel" aria-labelledby="rateTitle">
                                    <div className="panel-heading">
                                        <div>
                                            <h2 id="rateTitle">{tr('ratePanelTitle')}</h2>
                                            <p>{tr('ratePanelDesc')}</p>
                                        </div>
                                    </div>
                                    <div className="store-grid">
                                        <a
                                            className={`store-card${diagnostics.browser_name === 'Chrome' ? ' is-current' : ''}`}
                                            href={STORE_URLS.chrome}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            <div className="store-card-top">
                                                <strong>{tr('rateChromeTitle')}</strong>
                                                {diagnostics.browser_name === 'Chrome' && (
                                                    <span className="store-badge">{tr('rateCurrentBrowser')}</span>
                                                )}
                                            </div>
                                            <span className="store-card-desc">{tr('rateChromeDesc')}</span>
                                            <span className="store-card-cta">★ {tr('rateAction')}</span>
                                        </a>
                                        <a
                                            className={`store-card${diagnostics.browser_name === 'Edge' ? ' is-current' : ''}`}
                                            href={STORE_URLS.edge}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            <div className="store-card-top">
                                                <strong>{tr('rateEdgeTitle')}</strong>
                                                {diagnostics.browser_name === 'Edge' && (
                                                    <span className="store-badge">{tr('rateCurrentBrowser')}</span>
                                                )}
                                            </div>
                                            <span className="store-card-desc">{tr('rateEdgeDesc')}</span>
                                            <span className="store-card-cta">★ {tr('rateAction')}</span>
                                        </a>
                                    </div>
                                </section>

                                <section className="panel" aria-labelledby="feedbackFormTitle">
                                    <div className="panel-heading">
                                        <div>
                                            <h2 id="feedbackFormTitle">{tr('feedbackPanelTitle')}</h2>
                                            <p>{tr('feedbackPanelDesc')}</p>
                                        </div>
                                    </div>
                                    <form className="feedback-form" onSubmit={e => void handleSubmitFeedback(e)}>
                                        <div className="form-field">
                                            <span className="form-label">{tr('feedbackTypeLabel')}</span>
                                            <div className="segmented segmented-3" role="radiogroup" aria-label={tr('feedbackTypeLabel')}>
                                                {([
                                                    ['bug', tr('feedbackTypeBug')],
                                                    ['feature', tr('feedbackTypeFeature')],
                                                    ['other', tr('feedbackTypeOther')]
                                                ] as const).map(([type, label]) => {
                                                    const active = feedbackType === type;
                                                    return (
                                                        <button
                                                            key={type}
                                                            type="button"
                                                            className={`segmented-option${active ? ' is-active' : ''}`}
                                                            role="radio"
                                                            aria-checked={active}
                                                            onClick={() => setFeedbackType(type)}
                                                        >
                                                            {label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        <div className="form-field">
                                            <div className="form-label-row">
                                                <label className="form-label" htmlFor="feedbackMessage">{tr('feedbackMessageLabel')}</label>
                                                <span className="char-count">{feedbackMessage.length} / 2000</span>
                                            </div>
                                            <textarea
                                                id="feedbackMessage"
                                                className="engine-input feedback-textarea"
                                                rows={5}
                                                maxLength={2000}
                                                placeholder={tr('feedbackMessagePlaceholder')}
                                                value={feedbackMessage}
                                                onChange={e => {
                                                    setFeedbackMessage(e.target.value);
                                                    if (feedbackResult) setFeedbackResult(null);
                                                }}
                                            />
                                        </div>

                                        <div className="form-field">
                                            <label className="form-label" htmlFor="feedbackEmail">{tr('feedbackEmailLabel')}</label>
                                            <input
                                                id="feedbackEmail"
                                                type="email"
                                                className="engine-input"
                                                maxLength={120}
                                                placeholder={tr('feedbackEmailPlaceholder')}
                                                value={feedbackEmail}
                                                onChange={e => {
                                                    setFeedbackEmail(e.target.value);
                                                    if (feedbackResult) setFeedbackResult(null);
                                                }}
                                            />
                                        </div>

                                        <div className="diag-box">
                                            <strong>{tr('feedbackDiagTitle')}</strong>
                                            <p className="diag-note">{tr('feedbackDiagNote')}</p>
                                            <div className="diag-tags">
                                                <span>v{diagnostics.extension_version}</span>
                                                <span>{diagnostics.browser_name} {diagnostics.browser_version}</span>
                                                <span>{diagnostics.os_info}</span>
                                                {diagnostics.screen_info && <span>{diagnostics.screen_info}</span>}
                                                <span>lang: {diagnostics.ui_language}</span>
                                            </div>
                                        </div>

                                        {feedbackResult && (
                                            <div className={`feedback-banner is-${feedbackResult.type}`} role="status" aria-live="polite">
                                                {feedbackResult.text}
                                            </div>
                                        )}

                                        <div className="feedback-actions">
                                            <button
                                                type="submit"
                                                className="button button-primary"
                                                disabled={feedbackSubmitting || !feedbackMessage.trim()}
                                            >
                                                {feedbackSubmitting ? tr('feedbackSubmitting') : tr('feedbackSubmit')}
                                            </button>
                                        </div>
                                    </form>
                                </section>
                            </div>
                        </fieldset>
                    </main>
                </div>
            </div>

            <dialog ref={dialogRef} id="catalogDialog" className="catalog-dialog" aria-labelledby="catalogTitle">
                <div className="catalog-header">
                    <div>
                        <h2 id="catalogTitle">{catalogView === 'submit' ? tr('suggestTitle') : tr('catalogTitle')}</h2>
                        <p>{catalogView === 'submit' ? tr('suggestSubtitle') : tr('catalogSubtitle')}</p>
                    </div>
                    <button
                        type="button"
                        className="icon-button catalog-close"
                        id="closeCatalog"
                        aria-label={tr('catalogClose')}
                        onClick={() => dialogRef.current?.close()}
                    >
                        ×
                    </button>
                </div>

                {catalogView === 'submit' ? (
                    <form className="suggest-form" onSubmit={e => void handleSubmitEngine(e)}>
                        <div className="suggest-grid">
                            <div className="form-field">
                                <label className="form-label" htmlFor="suggestName">{tr('suggestNameLabel')}</label>
                                <input
                                    id="suggestName"
                                    type="text"
                                    className="engine-input"
                                    maxLength={80}
                                    placeholder={tr('suggestNamePlaceholder')}
                                    value={suggestName}
                                    onChange={e => {
                                        setSuggestName(e.target.value);
                                        if (suggestResult) setSuggestResult(null);
                                    }}
                                />
                            </div>
                            <div className="form-field">
                                <label className="form-label" htmlFor="suggestCategory">{tr('suggestCategoryLabel')}</label>
                                <select
                                    id="suggestCategory"
                                    className="setting-select"
                                    value={suggestCategory}
                                    onChange={e => setSuggestCategory(e.target.value)}
                                >
                                    {SUGGEST_CATEGORIES.map(([zh, en]) => (
                                        <option key={zh} value={zh}>
                                            {locale === 'en' ? en : zh}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div className="form-field">
                            <label className="form-label" htmlFor="suggestUrl">{tr('suggestUrlLabel')}</label>
                            <input
                                id="suggestUrl"
                                type="text"
                                className="engine-input"
                                data-field="url"
                                maxLength={500}
                                spellCheck={false}
                                placeholder={tr('suggestUrlPlaceholder')}
                                value={suggestUrl}
                                onChange={e => {
                                    setSuggestUrl(e.target.value);
                                    if (suggestResult) setSuggestResult(null);
                                }}
                            />
                        </div>
                        <div className="suggest-grid">
                            <div className="form-field">
                                <label className="form-label" htmlFor="suggestNote">{tr('suggestNoteLabel')}</label>
                                <input
                                    id="suggestNote"
                                    type="text"
                                    className="engine-input"
                                    maxLength={300}
                                    placeholder={tr('suggestNotePlaceholder')}
                                    value={suggestNote}
                                    onChange={e => setSuggestNote(e.target.value)}
                                />
                            </div>
                            <div className="form-field">
                                <label className="form-label" htmlFor="suggestEmail">{tr('suggestEmailLabel')}</label>
                                <input
                                    id="suggestEmail"
                                    type="email"
                                    className="engine-input"
                                    maxLength={120}
                                    placeholder={tr('suggestEmailPlaceholder')}
                                    value={suggestEmail}
                                    onChange={e => {
                                        setSuggestEmail(e.target.value);
                                        if (suggestResult) setSuggestResult(null);
                                    }}
                                />
                            </div>
                        </div>
                        {suggestResult && (
                            <div className={`feedback-banner is-${suggestResult.type}`} role="status" aria-live="polite">
                                {suggestResult.text}
                            </div>
                        )}
                        <div className="catalog-footer catalog-footer-inline">
                            <button
                                type="button"
                                className="button button-outline"
                                onClick={() => {
                                    setCatalogView('browse');
                                    setSuggestResult(null);
                                }}
                            >
                                {tr('catalogBackToList')}
                            </button>
                            <button
                                type="submit"
                                className="button button-primary"
                                disabled={suggestSubmitting || !suggestName.trim() || !suggestUrl.trim()}
                            >
                                {suggestSubmitting ? tr('suggestSubmitting') : tr('suggestSubmit')}
                            </button>
                        </div>
                    </form>
                ) : (
                    <>
                        <div className="catalog-toolbar">
                            <input
                                ref={catalogQueryRef}
                                type="search"
                                id="catalogQuery"
                                className="engine-input"
                                placeholder={tr('catalogSearchPlaceholder')}
                                aria-label={tr('catalogSearchAria')}
                                value={catalogQuery}
                                onChange={e => {
                                    setCatalogQuery(e.target.value);
                                    if (catalogListRef.current) catalogListRef.current.scrollTop = 0;
                                }}
                            />
                            <button
                                type="button"
                                className="button button-outline"
                                id="refreshCatalog"
                                disabled={catalogLoading}
                                onClick={() => void loadCatalog()}
                            >
                                {tr('catalogRefresh')}
                            </button>
                        </div>
                        <div id="catalogCategories" className="catalog-categories" aria-label={tr('catalogAllCategory')}>
                            {catalogCategories.map(category => {
                                const selected = category === catalogCategory;
                                const label = category === ALL_CATEGORY ? tr('catalogAllCategory') : category;
                                return (
                                    <button
                                        key={category}
                                        type="button"
                                        className={`category-chip${selected ? ' selected' : ''}`}
                                        data-category={label}
                                        aria-pressed={selected}
                                        onClick={() => {
                                            setCatalogCategory(category);
                                            if (catalogListRef.current) catalogListRef.current.scrollTop = 0;
                                        }}
                                    >
                                        {label}
                                    </button>
                                );
                            })}
                        </div>
                        <p id="catalogStatus" className="catalog-status" role="status" aria-live="polite">
                            {catalogStatus}
                        </p>
                        <div ref={catalogListRef} id="catalogList" className="catalog-list" aria-label={tr('catalogTitle')}>
                            {!matchedCatalog.length ? (
                                <p className="empty-state">
                                    {catalogLoading ? tr('catalogLoadingShort') : tr('catalogEmpty')}
                                </p>
                            ) : (
                                matchedCatalog.map(engine => {
                                    const added = existingUrlKeys.has(SearchCatalog.urlKey(engine.url));
                                    const checked = !added && catalogSelection.has(engine.id);
                                    let hostname = '';
                                    try { hostname = new URL(engine.url).hostname; } catch {}
                                    return (
                                        <label
                                            key={engine.id}
                                            className={`catalog-card${added ? ' already-added' : ''}${checked ? ' selected' : ''}`}
                                        >
                                            <input
                                                type="checkbox"
                                                data-id={engine.id}
                                                checked={checked}
                                                disabled={added || catalogLoading}
                                                aria-label={tr('catalogSelectAria', { name: engine.name })}
                                                onChange={e => {
                                                    setCatalogSelection(prev => {
                                                        const next = new Set(prev);
                                                        if (e.target.checked) next.add(engine.id);
                                                        else next.delete(engine.id);
                                                        return next;
                                                    });
                                                }}
                                            />
                                            <EngineFavicon name={engine.name} url={engine.url} />
                                            <span className="catalog-card-info">
                                                <strong>{engine.name}</strong>
                                                <span className="catalog-domain">{hostname}</span>
                                            </span>
                                            <span className="catalog-badge">{added ? tr('catalogAdded') : engine.category}</span>
                                        </label>
                                    );
                                })
                            )}
                        </div>
                        <div className="catalog-footer">
                            <div className="catalog-footer-left">
                                <button type="button" className="button button-outline" id="addManualSearch" onClick={addManualSearch}>
                                    {tr('catalogManualAdd')}
                                </button>
                                <button
                                    type="button"
                                    className="button button-soft"
                                    id="openSuggestEngine"
                                    onClick={() => {
                                        setSuggestResult(null);
                                        setCatalogView('submit');
                                    }}
                                >
                                    {tr('catalogSuggestBtn')}
                                </button>
                            </div>
                            <button
                                type="button"
                                className="button button-primary"
                                id="addSelectedEngines"
                                disabled={!catalogSelection.size || catalogLoading}
                                onClick={addSelectedEngines}
                            >
                                {catalogSelection.size ? tr('catalogAddSelectedCount', { count: catalogSelection.size }) : tr('catalogAddSelected')}
                            </button>
                        </div>
                    </>
                )}
            </dialog>
        </>
    );
}
