// index.js — waits for the League client, connects, and logs game phase changes.
// Run with:  npm install && npm start

import { readCred, request, connectWebSocket } from './lcu.js';
import { notify, getTopic } from './notifyMe.js';
import { createRemote } from './remote.js';

const POLL_MS = 2000;
const autoAccept = process.env.REMOTE_AUTO_ACCEPT === '1';
const PHASE_URI = '/lol-gameflow/v1/gameflow-phase';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...args) => console.log(new Date().toLocaleTimeString(), ...args);
const remote = createRemote({ log });

let lastPhase = null;
function handlePhase(phase) {
    if (phase === lastPhase) return;
    lastPhase = phase;
    log(`Phase: ${phase}`);
    remote.setPhase(phase);

    if (phase === 'ReadyCheck') {
        notify({
            title: 'match found!',
            message: autoAccept ? 'Queue popped! Accepting automatically.' : 'Queue popped! Accept now, you have 10 seconds.',
            priority: 5,
            tags: ['rotating_light', 'tada'],
        }).then((success) => success && log('Push sent: match found'));
    } else if (phase === 'ChampSelect') {
        notify({
            title: 'champion select started!',
            message: 'It\'s time to pick your champion!',
            priority: 4,
            tags: ['crossed_swords'],
        }).then((success) => success && log('Push sent: champion select'));
    }
    // later steps hook:
    // 'ChampSelect' -> start streaming the session to the phone UI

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
                remote.setCreds(creds);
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
                remote.handleEvent(evt);
            },
            onClose: () => {
                log('Client connection closed');
                remote.setCreds(null);
                finish();
            },
            onError: (err) => {
                log('WebSocket error:', err.message);
                remote.setCreds(null);
                finish();
            },
        });

        // Safety net so we never hang on a half-open socket.
        ws.on('unexpected-response', finish);
    });
}

async function main() {
    const topic = getTopic();

    if (process.argv.includes('--test-notify')) {
        log(`Sending test notifcation to topic "${topic}"...`);
        const ok = await notify({
            title: 'Test notification',
            message: 'If you can read this, phone alert is working.',
            priority: 4,
            tags: ['white_check_mark'],
        });
        log(ok ? 'Sent! Check your phone.' : 'Failed. See the error above.');
        process.exit(ok ? 0 : 1);
    }

    remote.start();
    // log(`Phone alerts topic: ${topic}`);
    log('Waiting for league client... (start at any time)');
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
