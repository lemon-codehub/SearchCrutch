export type FeedbackType = 'bug' | 'feature' | 'other';

export interface BrowserDiagnostics {
    extension_version: string;
    browser_name: string;
    browser_version: string;
    os_info: string;
    ui_language: string;
    screen_info: string;
    user_agent: string;
}

export interface FeedbackPayload extends BrowserDiagnostics {
    type: FeedbackType;
    message: string;
    email: string;
}

export const STORE_URLS = {
    chrome: 'https://chromewebstore.google.com/detail/%E4%BE%BF%E6%8D%B7%E6%90%9C%E7%B4%A2/oldegmeclddhhdpeaedkbfphghkmhnid/reviews',
    edge: 'https://microsoftedge.microsoft.com/addons/detail/mpobbihlicncajephnnbcdjmgfinplpf'
} as const;

export const FEEDBACK_ENDPOINT = 'https://lemontree.one/pb/api/feedback';
export const ENGINE_SUBMISSION_ENDPOINT = 'https://lemontree.one/pb/api/engine-submissions';

export interface EngineSubmissionPayload {
    name: string;
    name_en?: string;
    url: string;
    category: string;
    category_en?: string;
    note?: string;
    email?: string;
}

export async function submitEngineRecommendation(
    payload: EngineSubmissionPayload,
    fetchFn: typeof fetch = fetch
): Promise<{ success: boolean; id?: string; code?: string; error?: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
        const response = await fetchFn(ENGINE_SUBMISSION_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'omit',
            signal: controller.signal,
            body: JSON.stringify(payload)
        });
        const data = (await response.json().catch(() => ({}))) as {
            success?: boolean;
            id?: string;
            code?: string;
            error?: string;
        };
        if (!response.ok || !data.success) {
            return { success: false, code: data.code, error: data.error || `HTTP ${response.status}` };
        }
        return { success: true, id: data.id };
    } finally {
        clearTimeout(timer);
    }
}

export function detectBrowserFromUA(ua: string): { name: string; version: string } {
    const patterns: Array<[string, RegExp]> = [
        ['Edge', /Edg\/([\d.]+)/],
        ['Firefox', /Firefox\/([\d.]+)/],
        ['Opera', /OPR\/([\d.]+)/],
        ['Chrome', /Chrome\/([\d.]+)/],
        ['Safari', /Version\/([\d.]+).*Safari/]
    ];
    for (const [name, regex] of patterns) {
        const match = regex.exec(ua);
        if (match) return { name, version: match[1] };
    }
    return { name: 'Unknown', version: '' };
}

export function detectOsFromUA(ua: string, platform = ''): string {
    if (/Mac OS X ([\d_]+)/.test(ua)) {
        const v = RegExp.$1.replace(/_/g, '.');
        return `macOS ${v}`;
    }
    if (/Windows NT ([\d.]+)/.test(ua)) {
        return `Windows NT ${RegExp.$1}`;
    }
    if (/Linux/.test(ua)) return 'Linux';
    return platform || 'Unknown';
}

export function collectBrowserDiagnostics(extensionVersion: string, uiLanguage: string): BrowserDiagnostics {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const platform = typeof navigator !== 'undefined' ? navigator.platform : '';
    const browser = detectBrowserFromUA(ua);
    const os = detectOsFromUA(ua, platform);
    const screenInfo =
        typeof window !== 'undefined' && window.screen
            ? `${window.screen.width}x${window.screen.height} @${window.devicePixelRatio || 1}x`
            : '';

    return {
        extension_version: extensionVersion,
        browser_name: browser.name,
        browser_version: browser.version,
        os_info: os,
        ui_language: uiLanguage,
        screen_info: screenInfo,
        user_agent: ua
    };
}

export async function submitFeedback(
    payload: FeedbackPayload,
    fetchFn: typeof fetch = fetch
): Promise<{ success: boolean; id?: string; error?: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
        const response = await fetchFn(FEEDBACK_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'omit',
            signal: controller.signal,
            body: JSON.stringify(payload)
        });
        const data = (await response.json().catch(() => ({}))) as { success?: boolean; id?: string; error?: string };
        if (!response.ok || !data.success) {
            return { success: false, error: data.error || `HTTP ${response.status}` };
        }
        return { success: true, id: data.id };
    } finally {
        clearTimeout(timer);
    }
}
