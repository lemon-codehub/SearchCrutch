import { SearchConfig } from './config';
import type { AppLocale } from './i18n';

export interface CatalogEngine {
    id: string;
    name: string;
    url: string;
    category: string;
}

export type CatalogSource = 'online' | 'cache' | 'builtin';

export interface CatalogLoadResult {
    engines: CatalogEngine[];
    source: CatalogSource;
}

export interface CatalogDeps {
    locale?: AppLocale;
    fetchFn?: typeof fetch;
    storageLocal?: {
        get(keys: string[]): Promise<Record<string, unknown>>;
        set(items: Record<string, unknown>): Promise<void>;
    };
    getRuntimeUrl?: (path: string) => string;
    timeoutMs?: number;
}

interface BrowserCatalogApi {
    storage: {
        local: {
            get(keys: string[]): Promise<Record<string, unknown>>;
            set(items: Record<string, unknown>): Promise<void>;
        };
    };
    runtime: {
        getURL(path: string): string;
    };
}

function getDefaultBrowser(): BrowserCatalogApi | undefined {
    const g = globalThis as { browser?: BrowserCatalogApi; chrome?: BrowserCatalogApi };
    return g.browser ?? g.chrome;
}

export const SearchCatalog = {
    endpoint(locale: AppLocale = 'zh'): string {
        return `https://lemontree.one/pb/api/search-engines?lang=${locale}`;
    },

    validate(data: unknown): CatalogEngine[] {
        const obj = data as { version?: unknown; engines?: unknown } | null;
        if (!obj || obj.version !== 1 || !Array.isArray(obj.engines) || !obj.engines.length) {
            throw new Error('搜索引擎列表格式不正确');
        }
        const ids = new Set<string>();
        const urls = new Set<string>();
        return obj.engines.map((raw): CatalogEngine => {
            const engine = raw as { id?: unknown; name?: unknown; url?: unknown; category?: unknown } | null;
            if (!engine || typeof engine.id !== 'string' || !engine.id.trim() || ids.has(engine.id)) {
                throw new Error('搜索引擎标识缺失或重复');
            }
            const [validated] = SearchConfig.validate([engine]);
            if (!validated) throw new Error('搜索引擎名称与网址不能为空');
            const url = new URL(validated.url).href;
            if (urls.has(url)) throw new Error('搜索引擎网址重复');
            ids.add(engine.id);
            urls.add(url);
            return {
                id: engine.id,
                name: validated.name,
                url: validated.url,
                category: typeof engine.category === 'string' && engine.category.trim() ? engine.category.trim() : '其他'
            };
        });
    },

    async fetchList(url: string, fetchFn: typeof fetch = fetch, timeoutMs = 8000): Promise<CatalogEngine[]> {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await fetchFn(url, { signal: controller.signal, cache: 'no-cache', credentials: 'omit' });
            if (!response.ok) throw new Error(`查询失败（HTTP ${response.status}）`);
            return this.validate(await response.json());
        } finally {
            clearTimeout(timeout);
        }
    },

    async load(deps: CatalogDeps = {}): Promise<CatalogLoadResult> {
        const api = getDefaultBrowser();
        const fetchFn = deps.fetchFn ?? fetch;
        const storageLocal = deps.storageLocal ?? api?.storage.local;
        const getRuntimeUrl = deps.getRuntimeUrl ?? (path => api!.runtime.getURL(path));
        const timeoutMs = deps.timeoutMs ?? 8000;

        const locale = deps.locale ?? 'zh';
        try {
            const engines = await this.fetchList(this.endpoint(locale), fetchFn, timeoutMs);
            try {
                await storageLocal?.set({ engineCatalogCache: { version: 1, engines } });
            } catch (error) {
                console.warn('缓存搜索引擎列表失败:', error);
            }
            return { engines, source: 'online' };
        } catch (error) {
            console.warn('查询在线搜索引擎列表失败:', error);
            try {
                const cache = await storageLocal?.get(['engineCatalogCache']);
                if (cache?.engineCatalogCache) {
                    return { engines: this.validate(cache.engineCatalogCache), source: 'cache' };
                }
            } catch (cacheError) {
                console.warn('读取搜索引擎缓存失败:', cacheError);
            }
            const engines = await this.fetchList(getRuntimeUrl('data/search-engines.json'), fetchFn, timeoutMs);
            return { engines, source: 'builtin' };
        }
    },

    urlKey(url: string): string {
        try {
            return new URL(url.trim()).href;
        } catch {
            return url.trim();
        }
    }
};
