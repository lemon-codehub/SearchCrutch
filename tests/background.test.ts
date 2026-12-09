import { describe, expect, test } from 'vitest';
import { SearchConfig, type SearchEngine } from '../src/lib/config';
import { resolveLocale, t } from '../src/lib/i18n';
import {
    createBackgroundController,
    type BackgroundApi,
    type BackgroundRequest,
    type ContextMenuCreateProperties
} from '../src/lib/background-logic';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const copy = <T,>(data: T): T => JSON.parse(JSON.stringify(data));

function createEvent<T extends (...args: never[]) => unknown>() {
    const listeners: T[] = [];
    return {
        listeners,
        addListener(fn: T) {
            listeners.push(fn);
        }
    };
}

const engines: SearchEngine[] = [
    { name: '小红书', url: 'https://www.xiaohongshu.com/search_result?keyword=%s&type=51', enabled: true },
    { name: '百度', url: 'https://www.baidu.com/s?wd=%s', enabled: false },
    { name: '自定义', url: 'https://example.com/search/%s?source=menu', enabled: true }
];

function worker(
    data: Record<string, unknown> = { searchEngines: copy(engines) },
    menus = new Map<string, ContextMenuCreateProperties>(),
    options: { readError?: boolean } = {}
) {
    const writes: unknown[] = [];
    const tabs: Array<{ id?: number; url: string }> = [];
    const errors: unknown[] = [];

    const onInstalled = createEvent<() => void>();
    const onStartup = createEvent<() => void>();
    const onMessage = createEvent<(req: BackgroundRequest, sender: unknown, sendResponse: (res: unknown) => void) => boolean | void>();
    const onChanged = createEvent<(changes: Record<string, { oldValue?: unknown; newValue?: unknown }>, namespace: string) => void>();
    const onClicked = createEvent<(info: { menuItemId: string | number; selectionText?: string }) => void>();
    const onCommand = createEvent<(command: string) => void>();

    const api: BackgroundApi = {
        runtime: { onInstalled, onStartup, onMessage, lastError: null },
        storage: {
            sync: {
                async get() {
                    await sleep(15);
                    if (options.readError) throw new Error('storage unavailable');
                    return copy(data);
                },
                async set(value) {
                    writes.push(value);
                    Object.assign(data, copy(value));
                }
            },
            local: {
                async get() {
                    return { currentIndex: 99 };
                },
                async set(value) {
                    writes.push(value);
                }
            },
            onChanged
        },
        contextMenus: {
            onClicked,
            removeAll(cb) {
                setTimeout(() => {
                    menus.clear();
                    cb();
                }, 3);
            },
            create(properties, cb) {
                setTimeout(() => {
                    if (properties.id && menus.has(properties.id)) errors.push('Duplicate menu ID');
                    if (properties.id) menus.set(properties.id, properties);
                    cb();
                }, 3);
                return properties.id;
            }
        },
        commands: { onCommand },
        tabs: {
            async create(tab) {
                tabs.push(tab);
            },
            async query() {
                return [{ id: 7 }];
            },
            async update(id, tab) {
                tabs.push({ id, ...tab });
            }
        }
    };

    const controller = createBackgroundController(api, (...args) => errors.push(args));
    controller.register();

    return {
        api,
        controller,
        menus,
        writes,
        tabs,
        errors,
        data,
        events: { onInstalled, onStartup, onMessage, onChanged, onClicked, onCommand },
        idle: () => controller.idle(),
        message: (request: BackgroundRequest) =>
            new Promise<Record<string, unknown>>(resolve => {
                onMessage.listeners[0](request, {}, res => resolve(res as Record<string, unknown>));
            })
    };
}

const titles = (w: ReturnType<typeof worker>) => [...w.menus.values()].map(menu => menu.title);

describe('background & config', () => {
    test('startup waits for stored custom engines, builds in saved order and never writes defaults', async () => {
        const w = worker();
        for (const listener of w.events.onStartup.listeners) listener();
        expect(w.menus.size).toBe(0);
        await w.idle();
        expect(titles(w)).toEqual(['便捷搜索', '小红书', '自定义']);
        expect([...w.menus.keys()]).toEqual(['search-selection', 'search-0', 'search-2']);
        expect(w.writes.length).toBe(0);
        expect(w.errors.length).toBe(0);
    });

    test('a fresh worker after suspension restores custom menus without a startup event', async () => {
        const first = worker();
        await first.idle();
        const resumed = worker(first.data, first.menus);
        await resumed.idle();
        resumed.events.onClicked.listeners[0]({ menuItemId: 'search-0', selectionText: '猫 & dog' });
        await sleep(30);
        expect(resumed.tabs[0].url).toBe('https://www.xiaohongshu.com/search_result?keyword=%E7%8C%AB%20%26%20dog&type=51');
        expect(resumed.writes.length).toBe(0);
        expect(resumed.errors.length).toBe(0);
    });

    test('rapid save/reorder events serialize menu removal and creation using the latest storage', async () => {
        const w = worker();
        await w.idle();
        w.data.searchEngines = [engines[2], engines[0], engines[1]];
        for (let i = 0; i < 4; i++) {
            w.events.onChanged.listeners[0]({ searchEngines: { newValue: w.data.searchEngines } }, 'sync');
        }
        const response = await w.message({ action: 'refreshContextMenus' });
        expect(response.success).toBe(true);
        expect(titles(w)).toEqual(['便捷搜索', '自定义', '小红书']);
        expect(w.errors.length).toBe(0);
    });

    test('an intentionally empty or disabled list never falls back to default engines', async () => {
        for (const list of [[], engines.map(engine => ({ ...engine, enabled: false }))]) {
            const w = worker({ searchEngines: list });
            await w.idle();
            expect(w.menus.size).toBe(0);
            expect(((await w.message({ action: 'getSearchEngines' })).searchEngines as SearchEngine[]).length).toBe(list.length);
            expect((await w.message({ action: 'switchEngine' })).success).toBe(false);
        }
    });

    test('storage failure preserves existing menus and surfaces an error rather than loading defaults', async () => {
        const menus = new Map<string, ContextMenuCreateProperties>([['existing', { title: '自定义' }]]);
        const w = worker({}, menus, { readError: true });
        await w.idle();
        expect(titles(w)).toEqual(['自定义']);
        expect(w.writes.length).toBe(0);
        const response = await w.message({ action: 'getSearchEngines' });
        expect(response.success).toBe(false);
        expect(String(response.error)).toMatch(/storage unavailable/);
    });

    test('fresh install gets common defaults without overwriting storage during initialization', async () => {
        const w = worker({});
        await w.idle();
        expect(titles(w)).toEqual(['便捷搜索', 'Google', '百度', '必应', '小红书']);
        expect(w.writes.length).toBe(0);
    });

    test('right-click respects disabled engines and only accepts exact child menu IDs', async () => {
        const w = worker();
        await w.idle();
        for (const id of ['search-selection', 'search-1', 'search-2junk']) {
            w.events.onClicked.listeners[0]({ menuItemId: id, selectionText: 'test' });
        }
        await sleep(30);
        expect(w.tabs.length).toBe(0);
    });

    test('popup search uses complete ordered list and preserves open-in-new-tab preference', async () => {
        const w = worker({ searchEngines: copy(engines), settings: { openInNewTab: true } });
        await w.idle();
        expect((await w.message({ action: 'search', index: 2, query: 'a+b 中文' })).success).toBe(true);
        expect(w.tabs[0].url).toBe('https://example.com/search/a%2Bb%20%E4%B8%AD%E6%96%87?source=menu');
        expect((await w.message({ action: 'search', index: 1, query: 'test' })).success).toBe(false);
        (w.data.settings as Record<string, unknown>).openInNewTab = false;
        await w.message({ action: 'search', index: 0, query: 'test' });
        expect(w.tabs[1].id).toBe(7);
    });

    test('validation rejects invalid and partial rows without changing data, preserves order, and removes blank drafts', () => {
        for (const row of [
            { name: 'partial', url: '' },
            { name: '', url: 'https://example.com?q=%s' },
            { name: 'missing placeholder', url: 'https://example.com?q=test' },
            { name: 'invalid', url: 'javascript:alert("%s")' }
        ]) {
            expect(() => SearchConfig.validate([row])).toThrow(/第 1 个搜索引擎/);
        }
        const input = [engines[2], { name: '', url: '', enabled: true }, engines[0]];
        const before = JSON.stringify(input);
        expect(SearchConfig.validate(input).map(e => e.name)).toEqual(['自定义', '小红书']);
        expect(JSON.stringify(input)).toBe(before);
        expect(SearchConfig.searchUrl({ url: 'https://example.com/%s?q=%s' }, 'a b')).toBe('https://example.com/a%20b?q=a%20b');
    });

    test('legacy sparse arrays and blank form slots restore valid custom engines without rewriting storage', async () => {
        const stored = [engines[0], null, { name: '', url: '', enabled: false }, engines[2]];
        const w = worker({ searchEngines: stored });
        await w.idle();
        expect(titles(w)).toEqual(['便捷搜索', '小红书', '自定义']);
        expect(((await w.message({ action: 'getSearchEngines' })).searchEngines as SearchEngine[]).map(e => e.name)).toEqual(['小红书', '自定义']);
        expect((w.data.searchEngines as unknown[]).length).toBe(4);
        expect(w.writes.length).toBe(0);
    });

    test('disabling context menu removes menus, ignores clicks, and re-enabling via settings sync restores them', async () => {
        const w = worker({ searchEngines: copy(engines), settings: { enableContextMenu: false } });
        await w.idle();
        expect(w.menus.size).toBe(0);
        w.events.onClicked.listeners[0]({ menuItemId: 'search-0', selectionText: 'test' });
        await sleep(30);
        expect(w.tabs.length).toBe(0);

        (w.data.settings as Record<string, unknown>).enableContextMenu = true;
        w.events.onChanged.listeners[0](
            { settings: { oldValue: { enableContextMenu: false }, newValue: { enableContextMenu: true } } },
            'sync'
        );
        await w.idle();
        expect(titles(w)).toEqual(['便捷搜索', '小红书', '自定义']);

        (w.data.settings as Record<string, unknown>).enableContextMenu = false;
        const response = await w.message({ action: 'refreshContextMenus' });
        expect(response.success).toBe(true);
        expect(w.menus.size).toBe(0);
        expect(w.errors.length).toBe(0);
    });

    test('matchEngine detects search result pages accurately and ignores non-search pages', () => {
        const list: SearchEngine[] = [
            { name: 'Google', url: 'https://www.google.com/search?q=%s', enabled: true },
            { name: '百度', url: 'https://www.baidu.com/s?wd=%s', enabled: true },
            { name: '必应', url: 'https://cn.bing.com/search?q=%s', enabled: true },
            { name: '小红书', url: 'https://www.xiaohongshu.com/search_result?keyword=%s&type=51', enabled: true },
            { name: 'B站', url: 'https://search.bilibili.com/all?keyword=%s', enabled: true },
            { name: '抖音', url: 'https://www.douyin.com/search/%s', enabled: true },
            { name: '已禁用', url: 'https://www.zhihu.com/search?q=%s', enabled: false }
        ];

        expect(SearchConfig.matchEngine('https://www.google.com.hk/search?q=hello+world', list)?.query).toBe('hello world');
        expect(SearchConfig.matchEngine('https://www.baidu.com/s?word=%E7%8C%AB', list)?.query).toBe('猫');
        expect(SearchConfig.matchEngine('https://www.bing.com/search?q=coffee', list)?.engine.name).toBe('必应');
        expect(SearchConfig.matchEngine('https://search.bilibili.com/video?keyword=music', list)?.query).toBe('music');
        expect(SearchConfig.matchEngine('https://www.douyin.com/search/%E5%90%83%E6%92%AD?type=general', list)?.query).toBe('吃播');

        expect(SearchConfig.matchEngine('https://www.google.com/', list)).toBeNull();
        expect(SearchConfig.matchEngine('https://www.xiaohongshu.com/explore/123?keyword=foo', list)).toBeNull();
        expect(SearchConfig.matchEngine('https://www.zhihu.com/search?q=disabled', list)).toBeNull();
        expect(SearchConfig.matchEngine('chrome://extensions/', list)).toBeNull();
    });

    test('floating switcher and popup search box settings default and normalize invalid values', async () => {
        const w = worker({
            searchEngines: copy(engines),
            settings: {
                floatingSwitcherMode: 'invalid',
                selectionActionsPosition: 'middle',
                selectionTriggerMode: 'ctrl',
                selectionDisabledDomains: ['https://www.Notion.so/page', 'feishu.cn', 'FEISHU.CN', 'not a domain']
            }
        });
        await w.idle();
        const state = await SearchConfig.read(w.api.storage);
        expect(state.settings.floatingSwitcherEnabled).toBe(true);
        expect(state.settings.floatingSwitcherMode).toBe('dock');
        expect(state.settings.floatingSwitcherCapsuleIconOnly).toBe(false);
        expect(state.settings.popupSearchBoxEnabled).toBe(false);
        expect(state.settings.selectionToolbarEnabled).toBe(true);
        expect(state.settings.selectionCopyEnabled).toBe(true);
        expect(state.settings.selectionSiteSearchEnabled).toBe(false);
        expect(state.settings.selectionSiteSearchEngine).toBe('auto');
        expect(state.settings.selectionActionsPosition).toBe('after');
        expect(state.settings.selectionDisableSiteButtonEnabled).toBe(true);
        expect(state.settings.selectionTriggerMode).toBe('auto');
        expect(state.settings.language).toBe('auto');
        expect(state.settings.selectionDisabledDomains).toEqual(['notion.so', 'feishu.cn']);
    });

    test('i18n supports Chinese and English and localizes context menu title', async () => {
        expect(resolveLocale('en')).toBe('en');
        expect(resolveLocale('zh')).toBe('zh');
        expect(t('en', 'appName')).toBe('QuickSearch');
        expect(t('zh', 'appName')).toBe('便捷搜索');
        expect(t('en', 'actionSiteSearchTitle', { engine: 'Google', host: 'github.com' })).toBe('Site search github.com with Google');

        const w = worker({ searchEngines: copy(engines), settings: { language: 'en' } });
        await w.idle();
        expect(titles(w)[0]).toBe('QuickSearch');
    });

    test('domain blacklist matches exact hosts and subdomains without false suffix matches', () => {
        const list = ['feishu.cn', 'notion.so'];
        expect(SearchConfig.isDomainDisabled('https://docs.feishu.cn/docx/123', list)).toBe(true);
        expect(SearchConfig.isDomainDisabled('https://www.notion.so/workspace', list)).toBe(true);
        expect(SearchConfig.isDomainDisabled('https://notfeishu.cn/page', list)).toBe(false);
        expect(SearchConfig.isDomainDisabled('https://github.com/user/repo', list)).toBe(false);
        expect(SearchConfig.isDomainDisabled('chrome://extensions/', list)).toBe(false);
    });

    test('site search resolves preferred engine or falls back to general engines and formats site: query', () => {
        const list: SearchEngine[] = [
            { name: '小红书', url: 'https://www.xiaohongshu.com/search_result?keyword=%s&type=51', enabled: true },
            { name: '百度', url: 'https://www.baidu.com/s?wd=%s', enabled: true },
            { name: '必应', url: 'https://cn.bing.com/search?q=%s', enabled: true },
            { name: 'Google', url: 'https://www.google.com/search?q=%s', enabled: false }
        ];

        // Auto prefers enabled Bing over Baidu when Google is disabled
        const autoEngine = SearchConfig.resolveSiteSearchEngine(list, 'auto');
        expect(autoEngine?.name).toBe('必应');

        // Explicit user preference overrides auto
        const preferred = SearchConfig.resolveSiteSearchEngine(list, 'https://www.baidu.com/s?wd=%s');
        expect(preferred?.name).toBe('百度');

        // Disabled preferred engine falls back cleanly to auto
        const fallback = SearchConfig.resolveSiteSearchEngine(list, 'https://www.google.com/search?q=%s');
        expect(fallback?.name).toBe('必应');

        // Builds site:hostname query with www. stripped
        const url = SearchConfig.siteSearchUrl(preferred!, 'https://www.zhihu.com/question/123', 'React hooks');
        expect(url).toBe('https://www.baidu.com/s?wd=site%3Azhihu.com%20React%20hooks');
        expect(SearchConfig.siteSearchUrl(preferred!, 'chrome://extensions/', 'test')).toBeNull();
    });

    test('keyboard shortcuts switch active search tab to next/previous enabled engine and respect openInNewTab', async () => {
        const w = worker({ searchEngines: copy(engines), settings: { openInNewTab: false } });
        await w.idle();
        w.api.tabs.query = async () => [{ id: 12, url: 'https://www.xiaohongshu.com/search_result?keyword=%E7%8C%AB&type=51' }];

        w.events.onCommand.listeners[0]('switch-next');
        await sleep(40);
        expect(w.tabs.length).toBe(1);
        expect(w.tabs[0].id).toBe(12);
        expect(w.tabs[0].url).toBe('https://example.com/search/%E7%8C%AB?source=menu');

        (w.data.settings as Record<string, unknown>).openInNewTab = true;
        w.api.tabs.query = async () => [{ id: 12, url: 'https://example.com/search/%E7%8C%AB?source=menu' }];
        w.events.onCommand.listeners[0]('switch-pre');
        await sleep(40);
        expect(w.tabs.length).toBe(2);
        expect(w.tabs[1].id).toBeUndefined();
        expect(w.tabs[1].url).toBe('https://www.xiaohongshu.com/search_result?keyword=%E7%8C%AB&type=51');

        (w.data.settings as Record<string, unknown>).openInNewTab = false;
        expect((await w.message({ action: 'search', index: 0, query: 'dog', openInNewTab: true })).success).toBe(true);
        expect(w.tabs[2].id).toBeUndefined();
        expect(w.tabs[2].url).toBe('https://www.xiaohongshu.com/search_result?keyword=dog&type=51');
    });
});
