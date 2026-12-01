// connection layer for the League Client API

// The league client writes a 'lockfile' while it is running. It contains the LeagueClient: <pid>:<port>:<password>:<protocol>
// We use the port + password to talk to the client's local HTTPS server and websocket

import fs from 'node:fs'
import https from 'node:https'
import WebSocket from 'ws'

const candidate_path = [
    process.env.LOL_LOCKFILE,
    'C:\\Riot Games\\League of Legends\\lockfile'
].filter(Boolean);

const localAgent = new https.Agent({
    rejectUnauthorized: false
});

// returns the path of the first lockfile located 
export function findLockfile() {
    return candidate_path.find((p) => fs.existsSync(p));
}

// reads the lockfile and returns an object
export function parseLockfile(contents) {
    const [clientName, pid, port, password, protocol] = contents.trim().split(':');
    if (clientName !== 'LeagueClient' || !pid || !port || !password || !protocol) {
        throw new Error('Invalid lockfile content');
    }
    return { pid: Number(pid), port: Number(port), password, protocol };
}

// reads credentials from disk. Port and password will run the client launch.
export function readCred() {
    const path = findLockfile();
    if (!path) {
        return null;
    }
    try {
        return parseLockfile(fs.readFileSync(path, 'utf-8'));
    } catch (err) {
        return null;
    }
}

function authHeader(creds) {
    return 'Basic ' + Buffer.from(`riot:${creds.password}`).toString('base64');
}

// makes a request to the League Client API. Returns a promise that resolves with { status, data }
export function request(creds, method, path, body) {
    return new Promise((resolve, reject) => {
        const payload = body === undefined ? null : JSON.stringify(body);
        const req = https.request(
            {
                host: '127.0.0.1',
                port: creds.port,
                path,
                method,
                agent: localAgent,
                headers: {
                    Authorization: authHeader(creds),
                    Accept: 'application/json',
                    ...(payload && {
                        'Content-Type': 'application/json',
                        'Content-Length': Buffer.byteLength(payload),
                    }),
                },
            },
            (res) => {
                let raw = '';
                res.on('data', (chunk) => (raw += chunk));
                res.on('end', () => {
                    let data = raw;
                    try {
                        data = raw ? JSON.parse(raw) : null;
                    } catch {
                        /* leave as text */
                    }
                    resolve({ status: res.statusCode, data });
                });
            }
        );
        req.on('error', reject);
        if (payload) req.write(payload);
        req.end();
    });
}

// natural state on whether the websocket is receiving the API events.
export function connectWebSocket(creds, { onEvent, onOpen, onClose, onError }) {
    const ws = new WebSocket(`wss://127.0.0.1:${creds.port}/`, {
        agent: localAgent,
        headers: { Authorization: authHeader(creds) },
    });

    ws.on('open', () => {
        ws.send(JSON.stringify([5, 'OnJsonApiEvent']));
        onOpen?.();
    });

    ws.on('message', (raw) => {
        const text = raw.toString();
        if (!text) return;
        try {
            const message = JSON.parse(text);
            if (Array.isArray(message) && message[0] === 8 && message[2]) onEvent?.(message[2]);
        } catch {
        }
    });

    ws.on('close', () => {
        onClose?.();
    });
    ws.on('error', (err) => {
        onError?.(err);
    });
    return ws;
}