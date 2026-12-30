// remote.js — the server your phone talks to.
import http from "http";
import os from "os";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";
import { request } from "./lcu.js";
import {
  SESSION_URI,
  PICKABLE_URI,
  BANNABLE_URI,
  actionKey,
  findMyAction,
  shapeSession,
} from "./champSelect.js";
import QRCode from "qrcode";

const TOKEN_FILE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  ".remote-token",
);
const MAX_BODY_BYTES = 10_000;
const HEARTBEAT_MS = 25_000;

const READY_CHECK_URI = "/lol-matchmaking/v1/ready-check";
const READY_CHECK_ACCEPT_URI = `${READY_CHECK_URI}/accept`;
let autoAccept = process.env.REMOTE_AUTO_ACCEPT === "1";
const delayEnvironment = Number(process.env.REMOTE_AUTO_ACCEPT_DELAY);
const autoAcceptDelayMS =
  process.env.REMOTE_AUTO_ACCEPT_DELAY &&
  Number.isFinite(delayEnvironment) &&
  delayEnvironment >= 0
    ? delayEnvironment
    : 2000;

function shapeReadyCheck(data, seenAt) {
  if (!data || data.state !== "InProgress") return null;
  return {
    playerResponse: data.playerResponse ?? "None",
    timer: typeof data.timer === "number" ? data.timer : null,
    seenAt,
  };
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let cachedToken = null;

/** Token: env var > saved file > newly generated (and saved). */
export function getToken() {
  if (cachedToken) return cachedToken;

  const fromEnv = process.env.REMOTE_TOKEN?.trim();
  if (fromEnv) {
    cachedToken = fromEnv;
    return cachedToken;
  }

  try {
    const saved = fs.readFileSync(TOKEN_FILE, "utf8").trim();
    if (saved) {
      cachedToken = saved;
      return cachedToken;
    }
  } catch {
    /* no saved token yet */
  }

  cachedToken = crypto.randomBytes(24).toString("hex");
  try {
    fs.writeFileSync(TOKEN_FILE, cachedToken + "\n");
  } catch (err) {
    console.log(`Could not save token to ${TOKEN_FILE}: ${err.message}`);
  }
  return cachedToken;
}

// Compare hashes so the check is constant-time and length differences don't throw.
function tokenMatches(provided) {
  if (!provided) return false;
  const a = crypto.createHash("sha256").update(String(provided)).digest();
  const b = crypto.createHash("sha256").update(getToken()).digest();
  return crypto.timingSafeEqual(a, b);
}

function bearerToken(req) {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : null;
}

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && (i.family === "IPv4" || i.family === 4) && !i.internal)
    .map((i) => i.address);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > MAX_BODY_BYTES) {
        reject(new HttpError(413, "Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new HttpError(400, "Body must be valid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const WEB_DIRECTORY = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../app/dist",
);
const TYPE_OF_FILES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ttf: "font/ttf",
};

function runWeb(pathname, res) {
  const file = path.join(
    WEB_DIRECTORY,
    pathname === "/" ? "index.html" : pathname,
  );
  if (!file.startsWith(WEB_DIRECTORY + path.sep)) return false;
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
  res.writeHead(200, {
    "Content-Type":
      TYPE_OF_FILES[path.extname(file)] ?? "application/octet-stream",
  });
  fs.createReadStream(file).pipe(res);
  return true;
}

export function createRemote({
  log = console.log,
  port = Number(process.env.REMOTE_PORT) || 8787,
  host = process.env.REMOTE_HOST || "0.0.0.0",
} = {}) {
  // set REMOTE_DRY_RUN to 1 so nothing is sending to my game
  const dryRun = process.env.REMOTE_DRY_RUN === "1";
  const clients = new Set();

  let creds = null; // League client credentials, null while the client is closed
  let phase = null;
  let session = null; // raw champ select session, null outside champ select
  let lists = { pickable: [], bannable: [] };
  let listsKey = null;
  let dryHover = null; // dry run only: the last simulated hover, so lock can be rehearsed too
  let readyCheck = null; // readyCheck state
  let autoAcceptTimer = null;
  let autoAcceptFor = null; // seenAt of the ready check we already scheduled

  // ---------- state + broadcasting ----------

  function snapshot() {
    return {
      connected: Boolean(creds),
      phase,
      readyCheck,
      autoAccept,
      champSelect: session ? shapeSession(session, lists) : null,
      serverTime: Date.now(),
    };
  }

  function broadcast() {
    maybeAutoAcc();
    const message = JSON.stringify({ type: "state", state: snapshot() });
    for (const ws of clients) {
      if (ws.readyState === 1) ws.send(message);
    }
  }

  function clearSession() {
    session = null;
    lists = { pickable: [], bannable: [] };
    listsKey = null;
  }

  // Which champions can be picked/banned changes with each turn, so refetch
  // only when "what I can do" changes, not on every session update.
  async function refreshLists() {
    const c = creds;
    if (!c || !session) return;
    const key = actionKey(session);
    if (key === listsKey) return;
    listsKey = key;

    // The client can lag behind its own session events: right when the ban
    // turn starts, the bannable list may still be [-1]. When it's my turn
    // (outside PLANNING, where [-1] is normal), keep asking until it fills in or the turn changes (about 30 s).
    const a = findMyAction(session);
    const waiting =
      Boolean(a?.isInProgress) && session.timer?.phase !== "PLANNING";
    for (let attempt = 0; attempt < 60; attempt++) {
      if (creds !== c || listsKey !== key) return; // newer turn took over
      try {
        const [p, b] = await Promise.all([
          request(c, "GET", PICKABLE_URI),
          request(c, "GET", BANNABLE_URI),
        ]);
        if (creds !== c || listsKey !== key) return;
        lists = {
          pickable: p.status === 200 && Array.isArray(p.data) ? p.data : [],
          bannable: b.status === 200 && Array.isArray(b.data) ? b.data : [],
        };
      } catch (err) {
        log("Could not read champion lists:", err.message);
      }
      broadcast();
      const wanted = a?.type === "ban" ? lists.bannable : lists.pickable;
      if (!waiting || wanted.some((id) => id > 0)) return;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    // Still nothing: let the next session event try again.
    if (listsKey === key) listsKey = null;
  }

  async function refreshSession() {
    const c = creds;
    if (!c) return;
    try {
      const { status, data } = await request(c, "GET", SESSION_URI);
      session = status === 200 ? data : null;
    } catch {
      session = null;
    }
    if (!session) clearSession();
    broadcast();
    refreshLists();
  }

  function applyReadyCheck(data) {
    readyCheck = shapeReadyCheck(data, readyCheck?.seenAt ?? Date.now());
  }

  function maybeAutoAcc() {
    if (!autoAccept) return;

    if (!readyCheck) {
      clearTimeout(autoAcceptTimer);
      autoAcceptTimer = null;
      autoAcceptFor = null;
      return;
    }

    if (readyCheck.playerResponse !== "None") {
      clearTimeout(autoAcceptTimer);
      autoAcceptTimer = null;
      return;
    }

    if (autoAcceptFor === readyCheck.seenAt) return;

    autoAcceptFor = readyCheck.seenAt;
    log(`Auto-accepting ready check in ${autoAcceptDelayMS} ms`);
    autoAcceptTimer = setTimeout(() => {
      autoAcceptTimer = null;
      acceptReadyCheck().catch((err) =>
        log(`Auto accept failed: ${err.message}`),
      );
    }, autoAcceptDelayMS);
  }

  function setAutoAccept(on) {
    autoAccept = on;
    if (!on) {
      clearTimeout(autoAcceptTimer);
      autoAcceptTimer = null;
      autoAcceptFor = null;
    }
    log(`Auto-accept ${on ? "on" : "off"}`);
    broadcast();
    return { ok: true, autoAccept };
  }

  async function getMe() {
    if (!creds) throw new HttpError(503, "League client is not connected.");
    const r = await request(creds, "GET", "/lol-summoner/v1/current-summoner");
    if (r.status !== 200)
      throw new HttpError(
        502,
        `Could not read your account (HTTP ${r.status})`,
      );
    const { gameName, tagLine, displayName } = r.data;
    return { name: gameName ? `${gameName}#${tagLine}` : displayName };
  }

  async function refreshReadyCheck() {
    const c = creds;
    if (!c) return;
    let next = null;
    try {
      const { status, data } = await request(c, "GET", READY_CHECK_URI);
      if (status === 200) next = data;
    } catch {
      /* treat as no ready check for rn */
    }
    if (creds !== c) return; // the client went away while we were asking
    applyReadyCheck(next);
    broadcast();
  }

  // need hooks for the league client
  function setCreds(c) {
    creds = c;
    if (!c) {
      phase = null;
      readyCheck = null;
      clearSession();
      broadcast();
      return;
    }
    refreshSession();
    refreshReadyCheck();
  }

  function setPhase(p) {
    phase = p;
    if (p !== "ChampSelect") clearSession();
    if (p !== "ReadyCheck") readyCheck = null;
    broadcast();
  }

  function handleEvent(evt) {
    if (evt.uri === READY_CHECK_URI) {
      applyReadyCheck(evt.eventType === "Delete" ? null : evt.data);
      broadcast();
      return;
    }
    if (evt.uri !== SESSION_URI) return;
    if (evt.eventType === "Delete") {
      clearSession();
    } else {
      session = evt.data;
    }
    broadcast();
    refreshLists();
  }

  // commands that the phone can send to the League client
  async function freshSession() {
    const c = creds;
    if (!c) throw new HttpError(503, "League client is not connected");
    let r;
    try {
      r = await request(c, "GET", SESSION_URI);
    } catch (err) {
      throw new HttpError(
        502,
        `Could not reach the League client: ${err.message}`,
      );
    }
    if (r.status !== 200) throw new HttpError(409, "Not in champ select");
    return { c, s: r.data };
  }

  async function hoverChamp(championId) {
    const { c, s } = await freshSession();
    const action = findMyAction(s);
    if (!action)
      throw new HttpError(409, "No pick or ban is available to you right now");

    const verb = action.type === "ban" ? "banned" : "picked";
    const allowed = await request(
      c,
      "GET",
      action.type === "ban" ? BANNABLE_URI : PICKABLE_URI,
    ).catch(() => null);
    // Only trust the list when it has real champion IDs. The client can answer
    // [-1] ("nothing known") during a ban turn; then let the client decide.
    const known =
      Array.isArray(allowed?.data) && allowed.data.some((id) => id > 0);
    if (
      allowed?.status === 200 &&
      known &&
      !allowed.data.includes(championId)
    ) {
      throw new HttpError(
        400,
        `Champion ${championId} can't be ${verb} right now`,
      );
    }

    if (dryRun) {
      dryHover = { actionId: action.id, championId };
      log(
        `[dry run] would hover champion ${championId} on ${action.type} action ${action.id}`,
      );
      return {
        ok: true,
        dryRun: true,
        actionId: action.id,
        type: action.type,
        championId,
      };
    }

    const r = await request(c, "PATCH", `${SESSION_URI}/actions/${action.id}`, {
      championId,
    });
    if (r.status >= 300) {
      throw new HttpError(
        502,
        `League client rejected the ${action.type} (HTTP ${r.status})`,
      );
    }
    log(`Hovered champion ${championId} (${action.type})`);
    return { ok: true, actionId: action.id, type: action.type, championId };
  }

  async function lockChamp() {
    const { c, s } = await freshSession();
    const action = findMyAction(s, { inProgressOnly: true });
    if (!action) throw new HttpError(409, "It's not your turn yet");

    const me = s.myTeam?.find((p) => p.cellId === s.localPlayerCellId);
    const championId =
      action.championId ||
      (action.type === "pick" ? me?.championId : 0) ||
      (dryRun && dryHover?.actionId === action.id ? dryHover.championId : 0) ||
      0;
    if (!championId) throw new HttpError(409, "Hover a champion first");

    if (dryRun) {
      log(
        `[dry run] would lock champion ${championId} on ${action.type} action ${action.id}`,
      );
      return {
        ok: true,
        dryRun: true,
        actionId: action.id,
        type: action.type,
        championId,
      };
    }

    // The client can answer "OK" and still leave the pick/ban open, so after
    // each method, look at the session again and only stop once it is done.
    const base = `${SESSION_URI}/actions/${action.id}`;
    const isDone = async () => {
      for (let i = 0; i < 4; i++) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        const r = await request(c, "GET", SESSION_URI).catch(() => null);
        if (!r || r.status !== 200) return true; // session ended: nothing left open
        const a = (r.data.actions ?? []).flat().find((x) => x.id === action.id);
        if (!a || a.completed) return true;
      }
      return false;
    };
    const methods = [
      [
        "POST /complete",
        () => request(c, "POST", `${base}/complete`, { championId }),
      ],
      [
        "PATCH completed",
        () => request(c, "PATCH", base, { championId, completed: true }),
      ],
      [
        "POST /complete (full action)",
        () =>
          request(c, "POST", `${base}/complete`, {
            ...action,
            championId,
            completed: true,
          }),
      ],
    ];
    const tried = [];
    for (const [name, send] of methods) {
      let r;
      try {
        r = await send();
      } catch (err) {
        tried.push(`${name}: ${err.message}`);
        continue;
      }
      if (r.status >= 300) {
        tried.push(`${name}: HTTP ${r.status}`);
        continue;
      }
      if (await isDone()) {
        log(`Locked in champion ${championId} (${action.type}) via ${name}`);
        return {
          ok: true,
          actionId: action.id,
          type: action.type,
          championId,
          method: name,
        };
      }
      tried.push(`${name}: accepted but still open`);
    }
    log(`Lock-in failed. Tried: ${tried.join("; ")}`);
    throw new HttpError(
      502,
      `League client did not lock the ${action.type} (${tried.join("; ")})`,
    );
  }

  async function acceptReadyCheck() {
    const c = creds;
    if (!c) throw new HttpError(503, "League client is not connected");

    // Ask the client itself (GET), not our cached copy, so a stale phone
    // screen can't accept a ready check that is already over.
    let r;
    try {
      r = await request(c, "GET", READY_CHECK_URI);
    } catch (err) {
      throw new HttpError(
        502,
        `Could not reach the League client: ${err.message}`,
      );
    }
    const check = r.status === 200 ? r.data : null;
    if (!check || check.state !== "InProgress") {
      throw new HttpError(409, "No ready check is in progress");
    }
    if (check.playerResponse === "Accepted") {
      return { ok: true, accepted: true };
    }
    if (check.playerResponse === "Declined") {
      throw new HttpError(409, "You have already declined the match");
    }
    if (dryRun) {
      log(`[dry run] would accept the ready check`);
      return { ok: true, dryRun: true };
    }

    let r2;
    try {
      r2 = await request(c, "POST", READY_CHECK_ACCEPT_URI);
    } catch (err) {
      throw new HttpError(
        502,
        `Could not reach the League client: ${err.message}`,
      );
    }
    if (r2.status >= 300) {
      throw new HttpError(
        502,
        `League client rejected the accept (HTTP ${r2.status})`,
      );
    }
    log(`Accepted the ready check`);
    refreshReadyCheck();
    return { ok: true };
  }

  async function setSpells(spell1Id, spell2Id) {
    const { c } = await freshSession();
    if (dryRun) {
      log(`[dry run] would set spells ${spell1Id}, ${spell2Id}`);
      return { ok: true, dryRun: true };
    }
    const r = await request(c, "PATCH", `${SESSION_URI}/my-selection`, {
      spell1Id,
      spell2Id,
    });
    if (r.status >= 300)
      throw new HttpError(
        502,
        `League client rejected the spells (HTTP ${r.status})`,
      );
    log(`Set spells ${spell1Id}, ${spell2Id}`);
    return { ok: true };
  }

  async function getRunes() {
    const { c } = await freshSession();
    const [pages, current] = await Promise.all([
      request(c, "GET", "/lol-perks/v1/pages"),
      request(c, "GET", "/lol-perks/v1/currentpage"),
    ]);
    if (pages.status !== 200)
      throw new HttpError(
        502,
        `Could not read rune pages (HTTP ${pages.status})`,
      );
    return {
      currentId: current.status === 200 ? (current.data?.id ?? null) : null,
      pages: pages.data
        .filter((p) => p.isValid)
        .map((p) => ({
          id: p.id,
          name: p.name,
          styleId: p.primaryStyleId,
          subStyleId: p.subStyleId,
          perkIds: p.selectedPerkIds,
          editable: p.isEditable,
        })),
    };
  }

  async function setRunePage(pageId) {
    const { c } = await freshSession();
    if (dryRun) {
      log(`[dry run] would use rune page ${pageId}`);
      return { ok: true, dryRun: true };
    }
    const r = await request(c, "PUT", "/lol-perks/v1/currentpage", pageId);
    if (r.status >= 300)
      throw new HttpError(
        502,
        `League client rejected the rune page (HTTP ${r.status})`,
      );
    log(`Using rune page ${pageId}`);
    return { ok: true };
  }

  async function saveRunePage({
    id,
    name,
    primaryStyleId,
    subStyleId,
    perkIds,
  }) {
    const { c } = await freshSession();
    const page = {
      name,
      primaryStyleId,
      subStyleId,
      selectedPerkIds: perkIds,
      current: true,
    };
    if (dryRun) {
      log(`[dry run] would ${id ? "edit" : "create"} rune page "${name}"`);
      return { ok: true, dryRun: true };
    }
    const r = id
      ? await request(c, "PUT", `/lol-perks/v1/pages/${id}`, page)
      : await request(c, "POST", "/lol-perks/v1/pages", page);
    if (r.status >= 300) {
      throw new HttpError(
        502,
        `League client rejected the page: ${r.data?.message ?? `HTTP ${r.status}`}`,
      );
    }
    if (id) await setRunePage(id);
    log(`Saved rune page "${name}"`);
    return { ok: true };
  }

  // ---------- HTTP + WebSocket ----------

  const server = http.createServer(async (req, res) => {
    // CORS: the token is a header (not a cookie), so open CORS is fine and
    // lets you poke the API from a browser during development.
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Authorization, Content-Type",
    );
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    try {
      const { pathname } = new URL(req.url, "http://localhost");
      if (
        req.method === "GET" &&
        !pathname.startsWith("/api/") &&
        runWeb(pathname, res)
      )
        return;

      if (!tokenMatches(bearerToken(req)))
        throw new HttpError(401, "Missing or wrong token");

      if (req.method === "GET" && pathname === "/api/state") {
        return sendJson(res, 200, snapshot());
      }

      if (req.method === "POST" && pathname === "/api/hover") {
        const { championId } = await readJson(req);
        if (!Number.isInteger(championId) || championId <= 0) {
          throw new HttpError(400, "championId must be a positive integer");
        }
        return sendJson(res, 200, await hoverChamp(championId));
      }

      if (req.method === "POST" && pathname === "/api/lock") {
        return sendJson(res, 200, await lockChamp());
      }

      if (req.method === "POST" && pathname === "/api/accept") {
        return sendJson(res, 200, await acceptReadyCheck());
      }

      if (req.method === "POST" && pathname === "/api/spells") {
        const { spell1Id, spell2Id } = await readJson(req);
        if (
          ![spell1Id, spell2Id].every((n) => Number.isInteger(n) && n > 0) ||
          spell1Id === spell2Id
        ) {
          throw new HttpError(400, "the spells must be different!");
        }
        return sendJson(res, 200, await setSpells(spell1Id, spell2Id));
      }

      if (req.method === "GET" && pathname === "/api/runes") {
        return sendJson(res, 200, await getRunes());
      }

      if (req.method === "POST" && pathname === "/api/rune-page") {
        const { pageId } = await readJson(req);
        if (!Number.isInteger(pageId))
          throw new HttpError(400, "pageId is not a number");
        return sendJson(res, 200, await setRunePage(pageId));
      }

      if (req.method === "POST" && pathname === "/api/rune-save") {
        const body = await readJson(req);
        const ok =
          typeof body.name === "string" &&
          body.name.trim() &&
          Number.isInteger(body.primaryStyleId) &&
          Number.isInteger(body.subStyleId) &&
          Array.isArray(body.perkIds) &&
          body.perkIds.length === 9 &&
          body.perkIds.every(Number.isInteger) &&
          (body.id === undefined || Number.isInteger(body.id));
        if (!ok) throw new HttpError(400, "Invalid rune page");
        return sendJson(res, 200, await saveRunePage(body));
      }

      if (req.method === "POST" && pathname === "/api/auto-accept") {
        const { enabled } = await readJson(req);
        if (typeof enabled !== "boolean")
          throw new HttpError(400, "enabled must be true or false");
        return sendJson(res, 200, setAutoAccept(enabled));
      }

      if (req.method === "GET" && pathname === "/api/me") {
        return sendJson(res, 200, await getMe());
      }
      throw new HttpError(404, "Not found");
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) log("Remote server error:", err.message);
      sendJson(res, status, { error: err.message });
    }
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://localhost");
    const provided = bearerToken(req) ?? url.searchParams.get("token");
    if (url.pathname !== "/ws" || !tokenMatches(provided)) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.isAlive = true;
      ws.on("pong", () => (ws.isAlive = true));
      ws.on("close", () => clients.delete(ws));
      ws.on("error", () => clients.delete(ws));
      clients.add(ws);
      ws.send(JSON.stringify({ type: "state", state: snapshot() }));
    });
  });

  // Phones go to sleep and drop off silently; ping so dead sockets get cleaned up.
  const heartbeat = setInterval(() => {
    for (const ws of clients) {
      if (!ws.isAlive) {
        ws.terminate();
        clients.delete(ws);
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();

  // making the QR CODE port
  const PAIR_PORT = 8788; // this PC only, never add it to Tailscale
  const pairServer = http.createServer(async (req, res) => {
    if (req.headers.host !== `localhost:${PAIR_PORT}`) {
      res.writeHead(403);
      return res.end();
    }
    const ips = lanAddresses();
    const ip = ips.find((i) => i.startsWith("100.")) ?? ips[0];
    const img = await QRCode.toDataURL(
      `http://${ip}:${port}/#token=${getToken()}`,
      { width: 320 },
    );
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<title>Pass Me The Remote LOL</title>
    <body style="background:#0a1428;color:#f0e6d2;font-family:sans-serif;text-align:center">
    <h2>Scan with your iPhone</h2><img src="${img}">
    <p>Tap Share, then Add to Home Screen.</p>
    <p>Minimize this window. Closing it stops the app.</p></body>`);
  });

  function start() {
    server.on("error", (err) => log(`Remote server error: ${err.message}`));
    server.listen(port, host, () => {
      log(
        `Phone server listening on port ${port}${dryRun ? " (DRY RUN: commands are not sent)" : ""}${autoAccept ? `(AUTO-ACCEPT in ${autoAcceptDelayMS} ms)` : ""}`,
      );
      for (const ip of lanAddresses()) {
        log(`Phone URL: http://${ip}:${port}`);
      }
      // log(`Pairing token: ${getToken()}`);
    });
    pairServer.on("error", (err) => log(`Pair page error: ${err.message}`));
    pairServer.listen(PAIR_PORT, "127.0.0.1");
  }

  return {
    start,
    setCreds,
    setPhase,
    handleEvent,
    isAutoAccept: () => autoAccept,
  };
}
