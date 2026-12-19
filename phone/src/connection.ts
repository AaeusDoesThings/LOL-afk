import { Pairing } from "./storage";
import { normalizeBaseUrl, ApiError, ApiClient } from "./api";

export type Status = 'connecting' | 'live' | 'reconnecting' | 'auth-failed';

export class StateConnection {
    private ws: WebSocket | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private stopped = false;
    private attempt = 0;
    private base: string;
    private api: ApiClient;
    private watchdog: ReturnType<typeof setInterval> | null = null;
    private checking = false;

    constructor(
        private pairing: Pairing,
        private onState: (s: any) => void,
        private onStatus: (s: Status) => void,
    ) {
        this.base = normalizeBaseUrl(pairing.address);
        this.api = new ApiClient(this.base, pairing.token);
    }

    start() {
        this.stopped = false;
        this.open();
    }

    stop() {
        this.stopped = true;
        if (this.timer) clearTimeout(this.timer);
        this.ws?.close();
        this.ws = null;
    }

    private open() {
        if (this.stopped) return;
        this.onStatus(this.attempt === 0 ? 'connecting' : 'reconnecting');
        const url = this.base.replace(/^http/, 'ws') + `/ws?token=${encodeURIComponent(this.pairing.token)}`;
        const ws = new WebSocket(url);
        this.ws = ws;
        ws.onopen = () => {
            this.attempt = 0;
            this.onStatus('live');
            this.startWatchdog(ws);
        };
        ws.onmessage = (e) => {
            try {
                const msg = JSON.parse(String(e.data));
                if (msg?.type === 'state') this.onState(msg.state);
            } catch { }
        };
        ws.onerror = () => { };                       // onclose always follows
        ws.onclose = () => {
            // console.log('ws closed');
            this.stopWatchdog(); if (this.ws === ws) this.retry();
        };
    }

    private async retry() {
        if (this.stopped) return;
        this.attempt++;
        this.onStatus('reconnecting');
        try {
            this.onState(await this.api.state());    // also refreshes the screen
        } catch (err) {
            if (this.stopped) return;
            if (err instanceof ApiError && err.status === 401) {
                this.onStatus('auth-failed');
                this.stop();
                return;
            }
        }
        if (this.stopped) return;
        const delay = Math.min(1000 * 2 ** (this.attempt - 1), 10000);   // 1s, 2s, 4s ... max 10s
        this.timer = setTimeout(() => this.open(), delay);
    }

    private startWatchdog(ws: WebSocket) {
        this.stopWatchdog();
        this.watchdog = setInterval(async () => {
            // console.log('watchdog tick');
            if (this.checking) return;
            this.checking = true;
            try {
                await this.api.state();                  // throws if the server is unreachable
            } catch {
                // console.log('watchdog: server unreachable, reconnecting');
                if (this.stopped || this.ws !== ws) return;
                this.stopWatchdog();
                ws.onclose = null;                       // we handle the drop ourselves
                ws.close();
                this.ws = null;
                this.retry();
            } finally {
                this.checking = false;
            }
        }, 5000);
    }

    private stopWatchdog() {
        if (this.watchdog) clearInterval(this.watchdog);
        this.watchdog = null;
    }
}