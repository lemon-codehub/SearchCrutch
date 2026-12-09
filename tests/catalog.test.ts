import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { SearchCatalog } from '../src/lib/catalog';

const bundled = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../src/public/data/search-engines.json'), 'utf8')
);
const custom = {
    version: 1,
    engines: [{ id: 'remote', name: '服务器搜索', url: 'https://example.com/search/%s', category: '开发' }]
};
const remoteUrl = 'https://lemontree.one/pb/api/search-engines?lang=zh';
const localUrl = 'chrome-extension://test/data/search-engines.json';

function createCatalogHarness({
    remote = custom as unknown,
    status = 200,
    cached,
    cacheError = false,
    fastTimeout = false
}: {
    remote?: unknown;
    status?: number;
    cached?: unknown;
    cacheError?: boolean;
    fastTimeout?: boolean;
} = {}) {
    const calls: Array<{ url: string; options: RequestInit | undefined }> = [];
    const writes: Array<Record<string, unknown>> = [];

    const fetchFn = (async (input: RequestInfo | URL, options?: RequestInit) => {
        const url = String(input);
        calls.push({ url, options });
        if (url === localUrl) {
            return { ok: true, status: 200, json: async () => bundled } as Response;
        }
        if (fastTimeout) {
            return new Promise<Response>((_resolve, reject) => {
                options?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
            });
        }
        return { ok: status === 200, status, json: async () => remote } as Response;
    }) as typeof fetch;

    const storageLocal = {
        async get() {
            return { engineCatalogCache: cached };
        },
        async set(data: Record<string, unknown>) {
            if (cacheError) throw new Error('cache unavailable');
            writes.push(data);
        }
    };

    const load = () =>
        SearchCatalog.load({
            fetchFn,
            storageLocal,
            getRuntimeUrl: () => localUrl,
            timeoutMs: fastTimeout ? 5 : 8000
        });

    return { load, calls, writes };
}

describe('catalog', () => {
    test('remote JSON supplies the selectable list and only writes a separate local cache', async () => {
        const c = createCatalogHarness();
        const result = await c.load();
        expect(result.source).toBe('online');
        expect(result.engines[0].name).toBe('服务器搜索');
        expect(c.calls[0].url).toBe(remoteUrl);
        expect(c.calls[0].options?.credentials).toBe('omit');
        expect(Object.keys(c.writes[0])).toEqual(['engineCatalogCache']);
    });

    test('online result remains usable when cache storage fails', async () => {
        const c = createCatalogHarness({ cacheError: true });
        expect((await c.load()).source).toBe('online');
    });

    test('HTTP failure uses the last valid cache without falling back to defaults', async () => {
        const c = createCatalogHarness({ status: 503, cached: custom });
        const result = await c.load();
        expect(result.source).toBe('cache');
        expect(result.engines[0].name).toBe('服务器搜索');
        expect(c.calls.length).toBe(1);
    });

    test('offline with no valid cache uses the packaged JSON', async () => {
        const c = createCatalogHarness({ status: 404, cached: { version: 1, engines: [{}] } });
        const result = await c.load();
        expect(result.source).toBe('builtin');
        expect(result.engines.length).toBe(bundled.engines.length);
        expect(c.calls[1].url).toBe(localUrl);
    });

    test('malformed remote JSON uses a valid cache', async () => {
        const c = createCatalogHarness({ remote: { invalid: true }, cached: custom });
        expect((await c.load()).source).toBe('cache');
    });

    test('timeout aborts the remote request and uses the packaged list', async () => {
        const c = createCatalogHarness({ fastTimeout: true });
        expect((await c.load()).source).toBe('builtin');
        expect(c.calls[0].options?.signal?.aborted).toBe(true);
    });

    test('catalog validates IDs, URLs, placeholders, duplicate URLs and schema version', () => {
        for (const invalid of [
            { version: 2, engines: custom.engines },
            { version: 1, engines: [] },
            { version: 1, engines: [...custom.engines, ...custom.engines] },
            { version: 1, engines: [custom.engines[0], { ...custom.engines[0], id: 'another' }] },
            { version: 1, engines: [{ id: 'bad', name: '不安全', url: 'javascript:alert("%s")' }] },
            { version: 1, engines: [{ id: 'bad', name: '无关键词', url: 'https://example.com?q=hello' }] }
        ]) {
            expect(() => SearchCatalog.validate(invalid)).toThrow();
        }
        expect(SearchCatalog.validate({ version: 1, engines: [{ ...custom.engines[0], category: undefined }] })[0].category).toBe('其他');
        expect(SearchCatalog.validate(bundled).length).toBe(15);
    });

    test('duplicate URL keys normalize hostnames while preserving distinct search templates', () => {
        expect(SearchCatalog.urlKey(' HTTPS://EXAMPLE.COM/search?q=%s ')).toBe(SearchCatalog.urlKey('https://example.com/search?q=%s'));
        expect(SearchCatalog.urlKey('https://example.com/search?q=%s')).not.toBe(SearchCatalog.urlKey('https://example.com/other?q=%s'));
    });
});
