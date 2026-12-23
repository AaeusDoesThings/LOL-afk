// champSelect.js — helpers for the League client's champ select session.
//
// The raw session (GET /lol-champ-select/v1/session) is big and awkward.
// shapeSession() turns it into a small object that is easy to render on a phone.

export const SESSION_URI = '/lol-champ-select/v1/session';
export const PICKABLE_URI = '/lol-champ-select/v1/pickable-champion-ids';
export const BANNABLE_URI = '/lol-champ-select/v1/bannable-champion-ids';

// `actions` is an array of groups (ban phase, pick phase, ...). Flatten it.
const flatActions = (session) => (session.actions ?? []).flat();

export function findMyAction(session, { inProgressOnly = false } = {}) {
    const mine = flatActions(session).filter(
        (a) =>
            a.actorCellId === session.localPlayerCellId &&
            !a.completed &&
            (a.type === 'pick' || a.type === 'ban')
    );
    const planning = session?.timer?.phase === 'PLANNING';
    const active = planning ? null : mine.find((a) => a.isInProgress);
    if (active) return active;
    if (inProgressOnly) return null;
    return mine.find((a) => a.type === 'pick') ?? null;
}

/** Changes whenever "what I can do right now" changes (used to refetch champion lists). */
export function actionKey(session) {
    const a = findMyAction(session);
    const phase = session.timer?.phase ?? '';
    return a ? `${a.id}:${a.type}:${a.isInProgress}:${phase}` : `none:${phase}`;
}

/** Raw LCU session -> compact state for the phone. */
export function shapeSession(session, lists = {}) {
    const lockedCells = new Set(
        flatActions(session)
            .filter((a) => a.type === 'pick' && a.completed && a.championId > 0)
            .map((a) => a.actorCellId)
    );

    const player = (p) => ({
        spell1Id: p.spell1Id || 0,
        spell2Id: p.spell2Id || 0,
        cellId: p.cellId,
        position: p.assignedPosition || null,
        championId: p.championId || 0,
        intentChampionId: p.championPickIntent || 0,
        locked: lockedCells.has(p.cellId),
        isMe: p.cellId === session.localPlayerCellId,
    });

    const action = findMyAction(session);
    const timer = session.timer ?? {};
    const myCells = new Set((session.myTeam ?? []).map((p) => p.cellId));
    const banDone = flatActions(session).filter(
        (a) => a.type === 'ban' && a.completed && a.championId > 0);
    const bansFor = (fromClient, mine) => fromClient?.length ? fromClient : banDone.filter((a) => myCells.has(a.actorCellId) === mine).map((a) => a.championId);

    const myBans = bansFor(session.bans?.myTeamBans, true);
    const theirBans = bansFor(session.bans?.theirTeamBans, false);
    const taken = new Set([
        ...myBans,
        ...theirBans,
        ...flatActions(session)
            .filter((a) => a.type === 'pick' && a.completed && a.championId > 0)
            .map((a) => a.championId),
    ]);

    return {
        timer: {
            phase: timer.phase ?? null,
            timeLeftMs: Math.max(0, Math.round(timer.internalNowInEpochMs
        ? timer.internalNowInEpochMs + timer.adjustedTimeLeftInPhase - Date.now()
        : timer.adjustedTimeLeftInPhase ?? 0)),
            totalMs: timer.totalTimeInPhase ?? 0,
            infinite: Boolean(timer.isInfinite),
        },
        myCellId: session.localPlayerCellId,
        myTeam: (session.myTeam ?? []).map(player),
        theirTeam: (session.theirTeam ?? []).map(player),
        bans: {
            myTeam: myBans,
            theirTeam: theirBans
        },
        // What the phone should offer right now: hover/lock a pick or a ban.
        action: action
            ? {
                id: action.id,
                type: action.type,
                isMyTurn: Boolean(action.isInProgress),
                championId: action.championId || 0,
            }
            : null,
        pickableChampionIds: (lists.pickable ?? []).filter((id) => !taken.has(id)),
        bannableChampionIds: lists.bannable ?? [],
    };
}