import { SearchConfig, type SearchEngine } from './config';
import { resolveLocale, t } from './i18n';

export interface ContextMenuCreateProperties {
    id?: string;
    title?: string;
    contexts?: string[];
    parentId?: string | number;
}

export interface BackgroundApi {
    runtime: {
        lastError?: { message?: string } | null;
        onInstalled: { addListener(fn: () => void): void };
        onStartup: { addListener(fn: () => void): void };
        onMessage: {
            addListener(
                fn: (
                    request: BackgroundRequest,
                    sender: unknown,
                    sendResponse: (response: unknown) => void
                ) => boolean | void
            ): void;
        };
    };
    storage: {
        sync: {
            get(keys: string[]): Promise<Record<string, unknown>>;
            set(items: Record<string, unknown>): Promise<void>;
        };
        local: {
            get(keys: string[]): Promise<Record<string, unknown>>;
            set(items: Record<string, unknown>): Promise<void>;
        };
        onChanged: {
            addListener(fn: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, namespace: string) => void): void;
        };
    };
    contextMenus: {
        onClicked: {
            addListener(fn: (info: { menuItemId: string | number; selectionText?: string }) => void): void;
        };
        removeAll(cb: () => void): void;
        create(properties: ContextMenuCreateProperties, cb: () => void): unknown;
    };
    commands: {
        onCommand: { addListener(fn: (command: string) => void): void };
    };
    tabs: {
        create(props: { url: string }): Promise<unknown>;
        query(info: { active: boolean; currentWindow: boolean }): Promise<Array<{ id?: number; url?: string }>>;
        update(tabId: number, props: { url: string }): Promise<unknown>;
    };
}

export type BackgroundRequest =
    | { action: 'refreshContextMenus' }
    | { action: 'switchEngine'; direction?: number }
    | { action: 'getSearchEngines' }
    | { action: 'search'; index: number; query: string; openInNewTab?: boolean };

export function createBackgroundController(api: BackgroundApi, logError: (...args: unknown[]) => void = console.error) {
    let menuQueue: Promise<void> = Promise.resolve();

    function createMenu(properties: ContextMenuCreateProperties): Promise<void> {
        return new Promise((resolve, reject) => {
            api.contextMenus.create(properties, () => {
                const error = api.runtime.lastError;
                if (error) reject(new Error(error.message));
                else resolve();
            });
        });
    }

    function removeMenus(): Promise<void> {
        return new Promise((resolve, reject) => {
            api.contextMenus.removeAll(() => {
                const error = api.runtime.lastError;
                if (error) reject(new Error(error.message));
                else resolve();
            });
        });
    }

    function rebuildContextMenus(): Promise<void> {
        const next = menuQueue.then(async () => {
            const state = await SearchConfig.read(api.storage);
            await removeMenus();
            if (!state.settings.enableContextMenu) return;
            const enabled = state.searchEngines.filter(engine => engine && engine.enabled && engine.name && engine.url);
            if (!enabled.length) return;
            const locale = resolveLocale(state.settings.language);
            await createMenu({ id: 'search-selection', title: t(locale, 'appName'), contexts: ['selection'] });
            for (const [index, engine] of state.searchEngines.entries()) {
                if (!enabled.includes(engine)) continue;
                await createMenu({
                    id: `search-${index}`,
                    title: engine.name,
                    contexts: ['selection'],
                    parentId: 'search-selection'
                });
            }
        });
        menuQueue = next.catch(error => logError('恢复右键菜单失败:', error));
        return next;
    }

    function restoreMenus(): void {
        void rebuildContextMenus().catch(() => {});
    }

    async function switchEngine(direction: number) {
        const state = await SearchConfig.read(api.storage);
        const locale = resolveLocale(state.settings.language);
        const enabled = state.searchEngines.filter(engine => engine && engine.enabled && engine.name && engine.url);
        if (!enabled.length) return { success: false, error: t(locale, 'bgNoEnabledEngines') };
        const [tab] = await api.tabs.query({ active: true, currentWindow: true });
        const matched = tab?.url ? SearchConfig.matchEngine(tab.url, state.searchEngines) : null;
        const query = matched ? matched.query : SearchConfig.extractQuery(tab?.url, state.searchEngines);
        const matchedPos = matched ? enabled.indexOf(matched.engine) : -1;
        const baseIndex = matchedPos >= 0 ? matchedPos : state.currentIndex;
        const currentIndex = (baseIndex + direction + enabled.length) % enabled.length;
        await api.storage.local.set({ currentIndex });
        if (query && tab?.id !== undefined) {
            const url = SearchConfig.searchUrl(enabled[currentIndex], query);
            if (state.settings.openInNewTab) {
                await api.tabs.create({ url });
            } else {
                await api.tabs.update(tab.id, { url });
            }
            return { success: true, currentIndex, navigated: true, url };
        }
        return { success: true, currentIndex, navigated: false };
    }

    async function handleMessage(request: BackgroundRequest): Promise<unknown> {
        if (request.action === 'refreshContextMenus') {
            await rebuildContextMenus();
            return { success: true };
        }
        if (request.action === 'switchEngine') {
            return switchEngine(typeof request.direction === 'number' ? request.direction : 1);
        }
        const state = await SearchConfig.read(api.storage);
        const locale = resolveLocale(state.settings.language);
        if (request.action === 'getSearchEngines') {
            return { searchEngines: state.searchEngines, currentIndex: state.currentIndex };
        }
        const engine: SearchEngine | null = Number.isInteger(request.index) ? (state.searchEngines[request.index] ?? null) : null;
        if (!engine || !engine.enabled || typeof request.query !== 'string' || !request.query.trim()) {
            return { success: false, error: t(locale, 'bgInvalidSearch') };
        }
        const url = SearchConfig.searchUrl(engine, request.query);
        const openInNewTab = typeof request.openInNewTab === 'boolean' ? request.openInNewTab : state.settings.openInNewTab;
        if (openInNewTab) {
            await api.tabs.create({ url });
        } else {
            const [tab] = await api.tabs.query({ active: true, currentWindow: true });
            if (!tab || tab.id === undefined) throw new Error(t(locale, 'bgNoActiveTab'));
            await api.tabs.update(tab.id, { url });
        }
        return { success: true };
    }

    function register(): void {
        api.runtime.onInstalled.addListener(restoreMenus);
        api.runtime.onStartup.addListener(restoreMenus);

        api.contextMenus.onClicked.addListener(info => {
            void (async () => {
                const match = /^search-(\d+)$/.exec(String(info.menuItemId));
                if (!match || !info.selectionText) return;
                const state = await SearchConfig.read(api.storage);
                if (!state.settings.enableContextMenu) return;
                const engine = state.searchEngines[Number(match[1])];
                if (!engine || !engine.enabled) return;
                await api.tabs.create({ url: SearchConfig.searchUrl(engine, info.selectionText) });
            })().catch(error => logError('右键搜索失败:', error));
        });

        api.commands.onCommand.addListener(command => {
            if (command !== 'switch-pre' && command !== 'switch-next') return;
            void switchEngine(command === 'switch-pre' ? -1 : 1)
                .catch(error => logError('切换搜索引擎失败:', error));
        });

        api.runtime.onMessage.addListener((request, _sender, sendResponse) => {
            if (!request || !['getSearchEngines', 'switchEngine', 'search', 'refreshContextMenus'].includes(request.action)) {
                return;
            }
            handleMessage(request).then(
                sendResponse,
                (error: Error) => sendResponse({ success: false, error: error.message })
            );
            return true;
        });

        api.storage.onChanged.addListener((changes, namespace) => {
            if (namespace === 'sync' && (changes.searchEngines || changes.settings)) {
                restoreMenus();
            }
        });

        restoreMenus();
    }

    return {
        register,
        rebuildContextMenus,
        restoreMenus,
        switchEngine,
        handleMessage,
        idle: () => menuQueue
    };
}
