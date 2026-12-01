// notify.js — push notifications to your phone through ntfy.sh.
//
// How it works: you install the free "ntfy" app, subscribe to a topic name,
// and this script POSTs to https://ntfy.sh/<topic>. Anyone who knows the topic
// name can read AND send to it, so the name acts like a password. We generate
// a long random one on first run and save it next to the script.
//
// Override with the NTFY_TOPIC env var (or NTFY_SERVER for a self-hosted server).

import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = (process.env.NTFY_SERVER || 'https://ntfy.sh').replace(/\/+$/, '');
const TOPIC_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '.ntfy-topic');

let cachedTopic = null;

/** Returns the topic name: env var > saved file > newly generated (and saved). */
export function getTopic() {
    if (cachedTopic) return cachedTopic;

    // a blank or whitespace-only env var is treated as "no override"
    const fromEnv = process.env.NTFY_TOPIC?.trim();
    if (fromEnv) {
        cachedTopic = fromEnv
        return cachedTopic;
    }

    try {
        const saved = fs.readFileSync(TOPIC_FILE, 'utf8').trim();
        if (saved) {
            cachedTopic = saved;
            return cachedTopic;
        }
    } catch {
        /* no saved topic yet */
    }

    cachedTopic = `lol-champselect-${crypto.randomBytes(10).toString('hex')}`;
    try {
        fs.writeFileSync(TOPIC_FILE, cachedTopic + '\n');
    } catch (err) {
        console.log(`Could not save topic to ${TOPIC_FILE}: ${err.message}`);
    }
    return cachedTopic;
}

/**
 * Sends a push notification. Never throws: a failed push must not take down
 * the client listener. Resolves true on success, false on failure.
 *
 * priority: 1 (min) .. 5 (urgent). Urgent bypasses some do-not-disturb modes.
 * tags: ntfy emoji shortcodes, e.g. ['tada'] -> shows an emoji on the phone.
 * Note: header values must be plain ASCII, so keep `title` free of emoji
 * (use `tags` for those). The message body can be any text.
 */
export async function notify({ title, message, priority = 3, tags = [] }) {
    const topic = getTopic();
    try {
        const res = await fetch(`${SERVER}/${encodeURIComponent(topic)}`, {
            method: 'POST',
            headers: {
                Title: title,
                Priority: String(priority),
                ...(tags.length && { Tags: tags.join(',') }),
            },
            body: message,
            signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) {
            console.log(`Push failed: HTTP ${res.status}`);
            return false;
        }
        return true;
    } catch (err) {
        console.log(`Push failed: ${err.message}`);
        return false;
    }
}
