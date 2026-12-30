export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// "100.x.x.x" -> "http://100.x.x.x"
export function normalizeBaseUrl(address: string): string {
  let url = address.trim();
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  return url.replace(/\/+$/, "");
}

export class ApiClient {
  constructor(
    private baseUrl: string,
    private token: string,
  ) {}

  private async request(
    path: string,
    method = "GET",
    body?: unknown,
  ): Promise<any> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok)
        throw new ApiError(res.status, data?.error ?? `HTTP ${res.status}`);
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  state() {
    return this.request("/api/state");
  }
  accept() {
    return this.request("/api/accept", "POST");
  }
  lock() {
    return this.request("/api/lock", "POST");
  }
  hover(championId: number) {
    return this.request("/api/hover", "POST", { championId });
  }
  setSpells(spell1Id: number, spell2Id: number) {
    return this.request("/api/spells", "POST", { spell1Id, spell2Id });
  }
  runes() {
    return this.request("/api/runes");
  }
  setRunePage(pageId: number) {
    return this.request("/api/rune-page", "POST", { pageId });
  }
  saveRunePage(page: object) {
    return this.request("/api/rune-save", "POST", page);
  }

  setAutoAccept(enabled: boolean) {
    return this.request("/api/auto-accept", "POST", { enabled });
  }

  me() {
    return this.request("/api/me");
  }
}
