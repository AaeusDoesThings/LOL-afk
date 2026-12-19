export class ApiError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

// "100.78.84.49:8787" -> "http://100.78.84.49:8787"
export function normalizeBaseUrl(address: string): string {
    let url = address.trim();
    if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
    return url.replace(/\/+$/, '');
}

export class ApiClient {
    constructor(private baseUrl: string, private token: string) { }

    private async request(path: string, method = 'GET', body?: unknown): Promise<any> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
            const res = await fetch(`${this.baseUrl}${path}`, {
                method,
                headers: {
                    Authorization: `Bearer ${this.token}`,
                    ...(body ? { 'Content-Type': 'application/json' } : {}),
                },
                body: body ? JSON.stringify(body) : undefined,
                signal: controller.signal,
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) throw new ApiError(res.status, data?.error ?? `HTTP ${res.status}`);
            return data;
        } finally {
            clearTimeout(timer);
        }
    }

    state() { return this.request('/api/state'); }
    accept() { return this.request('/api/accept', 'POST'); }
    lock() { return this.request('/api/lock', 'POST'); }
    hover(championId: number) { return this.request('/api/hover', 'POST', { championId }); }
}