import type { LanguagePreference } from './i18n';

export type SwitcherMode = 'dock' | 'capsule';
export type SelectionActionsPosition = 'before' | 'after';
export type SelectionTriggerMode = 'auto' | 'alt';

export interface SearchEngine {
    name: string;
    url: string;
    enabled: boolean;
    builtin?: boolean;
}

export interface SearchSettings {
    language: LanguagePreference;
    openInNewTab: boolean;
    enableContextMenu: boolean;
    popupSearchBoxEnabled: boolean;
    selectionToolbarEnabled: boolean;
    selectionCopyEnabled: boolean;
    selectionSiteSearchEnabled: boolean;
    selectionSiteSearchEngine: string;
    selectionActionsPosition: SelectionActionsPosition;
    selectionDisableSiteButtonEnabled: boolean;
    selectionTriggerMode: SelectionTriggerMode;
    selectionDisabledDomains: string[];
    floatingSwitcherEnabled: boolean;
    floatingSwitcherMode: SwitcherMode;
    floatingSwitcherCapsuleIconOnly: boolean;
    clickToSwitch: boolean;
    googleDirectAccess: boolean;
    autoSync: boolean;
}

export interface SearchState {
    searchEngines: SearchEngine[];
    settings: SearchSettings;
    currentIndex: number;
}

export interface MatchedEngine {
    engine: SearchEngine;
    index: number;
    query: string;
}

export interface EngineValidationError extends Error {
    engineIndex?: number;
}

export interface StorageLike {
    sync: {
        get(keys: string[]): Promise<Record<string, unknown>>;
    };
    local: {
        get(keys: string[]): Promise<Record<string, unknown>>;
    };
}

function getDefaultStorage(): StorageLike {
    const api = (globalThis as { browser?: { storage: StorageLike }; chrome?: { storage: StorageLike } }).browser
        ?? (globalThis as { chrome?: { storage: StorageLike } }).chrome;
    if (!api?.storage) throw new Error('浏览器存储不可用');
    return api.storage;
}

export const SearchConfig = {
    defaultEngines(): SearchEngine[] {
        return [
            { name: 'Google', url: 'https://www.google.com/search?q=%s', enabled: true, builtin: true },
            { name: '百度', url: 'https://www.baidu.com/s?wd=%s', enabled: true, builtin: true },
            { name: '必应', url: 'https://cn.bing.com/search?q=%s', enabled: true, builtin: true },
            { name: '小红书', url: 'https://www.xiaohongshu.com/search_result?keyword=%s&type=51', enabled: true, builtin: true }
        ];
    },

    defaultSettings(): SearchSettings {
        return {
            language: 'auto',
            openInNewTab: false,
            enableContextMenu: true,
            popupSearchBoxEnabled: false,
            selectionToolbarEnabled: true,
            selectionCopyEnabled: true,
            selectionSiteSearchEnabled: false,
            selectionSiteSearchEngine: 'auto',
            selectionActionsPosition: 'after',
            selectionDisableSiteButtonEnabled: true,
            selectionTriggerMode: 'auto',
            selectionDisabledDomains: [],
            floatingSwitcherEnabled: true,
            floatingSwitcherMode: 'dock',
            floatingSwitcherCapsuleIconOnly: false,
            clickToSwitch: false,
            googleDirectAccess: true,
            autoSync: false
        };
    },

    normalizeSettings(raw: unknown): SearchSettings {
        const defaults = this.defaultSettings();
        const merged = {
            ...defaults,
            ...(raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Partial<SearchSettings>) : {})
        };
        if (merged.language !== 'auto' && merged.language !== 'zh' && merged.language !== 'en') {
            merged.language = defaults.language;
        }
        if (merged.floatingSwitcherMode !== 'dock' && merged.floatingSwitcherMode !== 'capsule') {
            merged.floatingSwitcherMode = defaults.floatingSwitcherMode;
        }
        if (typeof merged.selectionSiteSearchEngine !== 'string' || !merged.selectionSiteSearchEngine.trim()) {
            merged.selectionSiteSearchEngine = defaults.selectionSiteSearchEngine;
        }
        if (merged.selectionActionsPosition !== 'before' && merged.selectionActionsPosition !== 'after') {
            merged.selectionActionsPosition = defaults.selectionActionsPosition;
        }
        if (merged.selectionTriggerMode !== 'auto' && merged.selectionTriggerMode !== 'alt') {
            merged.selectionTriggerMode = defaults.selectionTriggerMode;
        }
        merged.selectionDisabledDomains = this.normalizeDomainList(merged.selectionDisabledDomains);
        return merged;
    },

    async read(storage: StorageLike = getDefaultStorage()): Promise<SearchState> {
        const [data, local] = await Promise.all([
            storage.sync.get(['searchEngines', 'settings']),
            storage.local.get(['currentIndex'])
        ]);
        const stored = data.searchEngines === undefined ? this.defaultEngines() : data.searchEngines;
        if (!Array.isArray(stored)) {
            throw new Error('搜索引擎配置格式错误，请在设置中导入有效备份');
        }
        const searchEngines = stored
            .filter((engine): engine is SearchEngine => engine != null)
            .filter(engine => {
                if (typeof engine.name !== 'string' || typeof engine.url !== 'string') {
                    throw new Error('搜索引擎配置格式错误，请在设置中导入有效备份');
                }
                return Boolean(engine.name.trim() || engine.url.trim());
            });
        const count = searchEngines.filter(engine => engine.enabled && engine.name && engine.url).length;
        const index = Number.isInteger(local.currentIndex) ? (local.currentIndex as number) : 0;
        return {
            searchEngines,
            settings: this.normalizeSettings(data.settings),
            currentIndex: count ? ((index % count) + count) % count : 0
        };
    },

    validate(engines: unknown): SearchEngine[] {
        if (!Array.isArray(engines)) throw new Error('搜索引擎列表格式不正确');
        return engines.flatMap((engine, index): SearchEngine[] => {
            const fail = (message: string): never => {
                const error: EngineValidationError = new Error(`第 ${index + 1} 个搜索引擎：${message}`);
                error.engineIndex = index;
                throw error;
            };
            if (!engine || typeof engine !== 'object' || typeof (engine as SearchEngine).name !== 'string' || typeof (engine as SearchEngine).url !== 'string') {
                fail('名称和网址格式不正确');
            }
            const item = engine as SearchEngine;
            const name = item.name.trim();
            const url = item.url.trim();
            if (!name && !url) return [];
            if (!name) fail('请填写名称');
            if (!url) fail('请填写搜索网址');
            if (!url.includes('%s')) fail('请用 %s 替换网址中的搜索关键词');
            let parsed: URL;
            try {
                parsed = new URL(url);
            } catch {
                fail('请填写有效的搜索网址');
            }
            if (!['http:', 'https:'].includes(parsed!.protocol)) {
                fail('网址须以 https:// 或 http:// 开头');
            }
            if (parsed!.username || parsed!.password) {
                fail('搜索网址不能包含账号或密码');
            }
            return [{ ...item, name, url, enabled: Boolean(item.enabled) }];
        });
    },

    searchUrl(engine: Pick<SearchEngine, 'url'>, query: string): string {
        const url = engine.url.replace(/%s/g, encodeURIComponent(query));
        if (!['http:', 'https:'].includes(new URL(url).protocol)) {
            throw new Error('搜索网址无效');
        }
        return url;
    },

    resolveSiteSearchEngine(engines: SearchEngine[], preferred = 'auto'): SearchEngine | null {
        const enabled = engines.filter(e => e && e.enabled && e.name && e.url && e.url.includes('%s'));
        if (!enabled.length) return null;
        if (preferred && preferred !== 'auto') {
            const exact = enabled.find(e => e.url === preferred);
            if (exact) return exact;
        }
        const hostOf = (e: SearchEngine) => {
            try { return new URL(e.url.replace(/%s/g, '')).hostname.toLowerCase().replace(/^www\./, ''); }
            catch { return ''; }
        };
        const priorities = [
            (h: string) => /^google\.[a-z.]+$/.test(h),
            (h: string) => /^(?:[a-z0-9-]+\.)?bing\.com$/.test(h),
            (h: string) => h === 'baidu.com',
            (h: string) => h === 'duckduckgo.com' || h === 'sogou.com'
        ];
        for (const test of priorities) {
            const found = enabled.find(e => test(hostOf(e)));
            if (found) return found;
        }
        return enabled[0];
    },

    siteSearchUrl(engine: Pick<SearchEngine, 'url'>, pageUrl: string, query: string): string | null {
        const trimmed = query.trim();
        if (!trimmed) return null;
        let parsed: URL;
        try {
            parsed = new URL(pageUrl);
        } catch {
            return null;
        }
        if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) return null;
        const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
        return this.searchUrl(engine, `site:${host} ${trimmed}`);
    },

    normalizeDomain(input: string): string | null {
        if (typeof input !== 'string') return null;
        const trimmed = input.trim();
        if (!trimmed || /\s/.test(trimmed)) return null;
        let host = '';
        try {
            const url = /^[a-z]+:\/\//i.test(trimmed) ? new URL(trimmed) : new URL(`https://${trimmed}`);
            host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
        } catch {
            return null;
        }
        if (!host || !host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) return null;
        return host;
    },

    normalizeDomainList(list: unknown): string[] {
        if (!Array.isArray(list)) return [];
        const seen = new Set<string>();
        const result: string[] = [];
        for (const item of list) {
            const domain = typeof item === 'string' ? this.normalizeDomain(item) : null;
            if (domain && !seen.has(domain)) {
                seen.add(domain);
                result.push(domain);
            }
        }
        return result;
    },

    isDomainDisabled(pageUrl: string | null | undefined, disabledDomains: string[]): boolean {
        if (!pageUrl || !Array.isArray(disabledDomains) || !disabledDomains.length) return false;
        let host = '';
        try {
            const parsed = new URL(pageUrl);
            if (!['http:', 'https:'].includes(parsed.protocol)) return false;
            host = parsed.hostname.toLowerCase().replace(/^www\./, '');
        } catch {
            return false;
        }
        if (!host) return false;
        return disabledDomains.some(raw => {
            const domain = this.normalizeDomain(raw);
            return Boolean(domain && (host === domain || host.endsWith(`.${domain}`)));
        });
    },

    faviconUrl(engine: Pick<SearchEngine, 'url'> | null | undefined): string | null {
        if (!engine || typeof engine.url !== 'string') return null;
        try {
            const url = new URL(engine.url.replace(/%s/g, ''));
            if (url.hostname === 'search.bilibili.com') return 'https://www.bilibili.com/favicon.ico';
            if (url.hostname === 's.taobao.com') return 'https://www.taobao.com/favicon.ico';
            if (url.hostname === 's.weibo.com') return 'https://weibo.com/favicon.ico';
            if (url.hostname === 'search.jd.com') return 'https://www.jd.com/favicon.ico';
            return `${url.protocol}//${url.hostname}/favicon.ico`;
        } catch {
            return null;
        }
    },

    hostsMatch(pageHost: string, templateHost: string): boolean {
        const norm = (host: string) => host.toLowerCase().replace(/^www\./, '');
        const a = norm(pageHost);
        const b = norm(templateHost);
        if (a === b) return true;
        if (/^google\.[a-z.]+$/.test(a) && /^google\.[a-z.]+$/.test(b)) return true;
        if (/^(?:[a-z0-9-]+\.)?bing\.com$/.test(a) && /^(?:[a-z0-9-]+\.)?bing\.com$/.test(b)) return true;
        if (['x.com', 'twitter.com'].includes(a) && ['x.com', 'twitter.com'].includes(b)) return true;
        return false;
    },

    matchEngine(pageUrl: string | null | undefined, engines: SearchEngine[]): MatchedEngine | null {
        if (!pageUrl || !Array.isArray(engines)) return null;
        let page: URL;
        try {
            page = new URL(pageUrl);
        } catch {
            return null;
        }
        if (!['http:', 'https:'].includes(page.protocol)) return null;
        const normPath = (p: string) => p.toLowerCase().replace(/\/+$/, '') || '/';
        const pagePath = normPath(page.pathname);
        const token = 'SC_QUERY_TOKEN';

        for (const [index, engine] of engines.entries()) {
            if (!engine || !engine.enabled || !engine.name || !engine.url || !engine.url.includes('%s')) continue;
            let tpl: URL;
            try {
                tpl = new URL(engine.url.replace(/%s/g, token));
            } catch {
                continue;
            }
            if (!this.hostsMatch(page.hostname, tpl.hostname)) continue;

            if (tpl.pathname.includes(token)) {
                const escaped = tpl.pathname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(token, '([^/]+)');
                const match = new RegExp(`^${escaped}(?:/.*)?$`, 'i').exec(page.pathname);
                if (!match) continue;
                let query = match[1];
                try {
                    query = decodeURIComponent(query);
                } catch {}
                if (query.trim()) return { engine, index, query: query.trim() };
                continue;
            }

            let paramKey: string | null = null;
            for (const [key, value] of tpl.searchParams.entries()) {
                if (value.includes(token)) {
                    paramKey = key;
                    break;
                }
            }
            if (!paramKey) continue;

            const tplPath = normPath(tpl.pathname);
            const isSearchSubdomain = /^(search|s)\./i.test(tpl.hostname);
            const isBaiduAlias = tpl.hostname.toLowerCase().endsWith('baidu.com') && pagePath === '/baidu';
            if (pagePath !== tplPath && !isSearchSubdomain && !isBaiduAlias) continue;

            let query = page.searchParams.get(paramKey);
            if (!query && tpl.hostname.toLowerCase().endsWith('baidu.com') && paramKey === 'wd') {
                query = page.searchParams.get('word');
            }
            if (query && query.trim()) return { engine, index, query: query.trim() };
        }
        return null;
    },

    extractQuery(pageUrl: string | null | undefined, engines: SearchEngine[]): string | null {
        const matched = this.matchEngine(pageUrl, engines);
        if (matched) return matched.query;
        if (!pageUrl) return null;
        try {
            const urlObj = new URL(pageUrl);
            if (!['http:', 'https:'].includes(urlObj.protocol)) return null;
            const hostname = urlObj.hostname.toLowerCase();
            if (hostname.includes('douyin.com')) {
                const match = urlObj.pathname.match(/\/search\/([^/?#]+)/);
                if (match?.[1]) return decodeURIComponent(match[1]).trim() || null;
            }
            if (hostname.includes('youtube.com')) {
                const q = urlObj.searchParams.get('search_query');
                if (q?.trim()) return q.trim();
            }
            if (hostname.includes('google')) return urlObj.searchParams.get('q')?.trim() || null;
            if (hostname.includes('baidu')) return (urlObj.searchParams.get('wd') || urlObj.searchParams.get('word'))?.trim() || null;
            if (hostname.includes('bing')) return urlObj.searchParams.get('q')?.trim() || null;
            if (hostname.includes('sogou')) return urlObj.searchParams.get('query')?.trim() || null;
            if (hostname.includes('yahoo')) return urlObj.searchParams.get('p')?.trim() || null;
            if (hostname.includes('duckduckgo')) return urlObj.searchParams.get('q')?.trim() || null;
            if (hostname.includes('yandex')) return urlObj.searchParams.get('text')?.trim() || null;

            for (const param of ['q', 'query', 'search', 'keyword', 'term']) {
                const value = urlObj.searchParams.get(param);
                if (value?.trim()) return value.trim();
            }
            return null;
        } catch {
            return null;
        }
    }
};
