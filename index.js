// index.js — waits for the League client, connects, and logs game phase changes.
// Run with:  npm install && npm start

import { readCred, request, connectWebSocket } from './lcu.js';

const POLL_MS = 2000;
const PHASE_URI = '/lol-gameflow/v1/gameflow-phase';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...args) => console.log(new Date().toLocaleTimeString(), ...args);

let lastPhase = null;
function handlePhase(phase) {
    if (phase === lastPhase) return;
    lastPhase = phase;
    log(`Phase: ${phase}`);
    // Later steps hook in here:
    //   'ReadyCheck'  -> push notification / auto-accept
    //   'ChampSelect' -> start streaming the session to the phone
}

/** Resolves once the client closes (or the connection fails). */
function runSession(creds) {
    return new Promise((resolve) => {
        let done = false;
        const finish = () => {
            if (!done) {
                done = true;
                resolve();
            }
        };

        const ws = connectWebSocket(creds, {
            onOpen: async () => {
                log(`Connected to League client on port ${creds.port}`);
                // The WebSocket only sends *changes*, so fetch the current phase once.
                try {
                    const { status, data } = await request(creds, 'GET', PHASE_URI);
                    if (status === 200) handlePhase(data);
                } catch (err) {
                    log('Could not read initial phase:', err.message);
                }
            },
            onEvent: (evt) => {
                if (evt.uri === PHASE_URI) handlePhase(evt.data);
            },
            onClose: () => {
                log('Client connection closed');
                finish();
            },
            onError: (err) => {
                log('WebSocket error:', err.message);
                finish();
            },
        });

        // Safety net so we never hang on a half-open socket.
        ws.on('unexpected-response', finish);
    });
}

async function main() {
    log('Waiting for the League client... (start it any time)');
    while (true) {
        const creds = readCred();
        if (!creds) {
            await sleep(POLL_MS);
            continue;
        }
        lastPhase = null;
        await runSession(creds);
        log('Waiting for the League client...');
        await sleep(POLL_MS);
    }
}

main();
