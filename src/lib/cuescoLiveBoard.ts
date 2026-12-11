import type { LiveSessionItem } from "@/components/live/types";

/**
 * Five&Six (Cuesco) live board state.
 *
 * Τα «webtables» HTML που ήδη διαβάζουμε δίνουν μόνο σκορ, INN, Avg και HR. Το τρέχον
 * σερί και το ποιος είναι στο τραπέζι υπάρχουν σε ΞΕΧΩΡΙΣΤΟ endpoint: το scoreboard
 * των τραπεζιών τους (score.cuesco.net) διαβάζει `POST /board/getRedisLastData` με
 * `keyName=TOURNAMENT-<matchId>` και επιστρέφει `player1/2.current_score` (σερί που
 * γράφεται τώρα) και `current_player` (ποιος παίζει).
 *
 * Το matchId ανά τραπέζι δεν υπάρχει στο webtables HTML· το δίνει το mobile live
 * feed `umbeu.cueuny.com/tournament/live/tables?tournament_id=<idx>` (κουμπί
 * `btn_open` με `href="<matchId>" p1="<id>" p2="<id>"`), που έχει και τα ονόματα
 * ώστε να ταιριάξουμε τις πλευρές.
 *
 * Και τα δύο είναι ανεπίσημα: κάθε κλήση έχει timeout και οποιοδήποτε σφάλμα
 * επιστρέφει τα δεδομένα όπως ήταν (χωρίς σερί), ώστε να μη σπάσει ποτέ η κάρτα.
 */

const CUEUNY_BASE_URL = process.env.CUESCO_CUEUNY_URL ?? "http://umbeu.cueuny.com";
const CUESCO_BOARD_BASE_URL = process.env.CUESCO_BOARD_URL ?? "http://score.cuesco.net";
const REQUEST_TIMEOUT_MS = 5000;
const REQUEST_HEADERS = {
  "User-Agent": "BilliardToday live tables",
  "X-Requested-With": "XMLHttpRequest",
};

export type CuescoTableRef = {
  tableNumber: string;
  matchId: string | null;
  playerAName: string;
  playerBName: string;
  playerAId: string | null;
  playerBId: string | null;
};

export type CuescoBoardPlayer = {
  id: string | null;
  score: number;
  run: number;
  hr: number;
  hr2: number;
  innings: number;
  timeoutsUsed: number;
};

export type CuescoBoardState = {
  status: string | null;
  currentPlayerId: string | null;
  player1: CuescoBoardPlayer;
  player2: CuescoBoardPlayer;
};

const stripTags = (value: string) =>
  value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

const toNumber = (value: unknown): number => {
  const parsed = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeName = (value?: string | null) =>
  (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const tableNumberFromLabel = (label?: string | null) => {
  const match = String(label ?? "").match(/(\d+)/);
  return match?.[1] ?? "";
};

const fetchText = async (url: string, init?: RequestInit): Promise<string | null> => {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...init,
      headers: { ...REQUEST_HEADERS, ...(init?.headers ?? {}) },
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
};

/** Table → matchId (+ Cuesco player ids) από το mobile live feed του Five&Six. */
export const fetchCuescoTableRefs = async (
  competitionIdx: string,
): Promise<Map<string, CuescoTableRef>> => {
  const refs = new Map<string, CuescoTableRef>();
  const cleanIdx = String(competitionIdx || "").trim();
  if (!cleanIdx) return refs;

  const url = `${CUEUNY_BASE_URL}/tournament/live/tables?tournament_id=${encodeURIComponent(cleanIdx)}`;
  const html = await fetchText(url);
  if (!html) return refs;

  for (const panel of html.split('<div class="panel_box top_info">').slice(1)) {
    const tableMatch = panel.match(/<span class="tb_tit"><b>(.*?)<\/b><\/span>/i);
    const tableNumber = tableNumberFromLabel(stripTags(tableMatch?.[1] ?? ""));
    if (!tableNumber) continue;

    const names = Array.from(
      panel.matchAll(/<div class="name">\s*<p>(.*?)<\/p>/gis),
      (match) => stripTags(match[1] || ""),
    );
    const openButton = panel.match(/<a\b[^>]*class="[^"]*btn_open[^"]*"[^>]*>/i)?.[0] ?? "";
    const href = openButton.match(/\bhref="(\d+)"/i)?.[1] ?? null;
    const p1 = openButton.match(/\bp1="(\d+)"/i)?.[1] ?? null;
    const p2 = openButton.match(/\bp2="(\d+)"/i)?.[1] ?? null;

    refs.set(tableNumber, {
      tableNumber,
      matchId: href,
      playerAName: names[0] || "",
      playerBName: names[1] || "",
      playerAId: p1,
      playerBId: p2,
    });
  }

  return refs;
};

/** Ζωντανή κατάσταση ενός τραπεζιού: σερί ανά παίκτη + ποιος είναι στο τραπέζι. */
export const fetchCuescoBoardState = async (matchId: string): Promise<CuescoBoardState | null> => {
  const cleanId = String(matchId || "").trim();
  if (!cleanId) return null;

  const body = new URLSearchParams({ keyName: `TOURNAMENT-${cleanId}` }).toString();
  const raw = await fetchText(`${CUESCO_BOARD_BASE_URL}/board/getRedisLastData`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  const game = (parsed as { game?: Record<string, unknown> } | null)?.game;
  if (!game || typeof game !== "object") return null;

  const readPlayer = (value: unknown): CuescoBoardPlayer => {
    const player = (value ?? {}) as Record<string, unknown>;
    return {
      id: player.id != null ? String(player.id) : null,
      score: toNumber(player.score),
      run: toNumber(player.current_score),
      hr: toNumber(player.hr),
      hr2: toNumber(player.hr2),
      innings: toNumber(player.innings),
      timeoutsUsed: toNumber(player.used_timeouts),
    };
  };

  return {
    status: typeof game.status === "string" ? game.status : null,
    currentPlayerId: game.current_player != null ? String(game.current_player) : null,
    player1: readPlayer(game.player1),
    player2: readPlayer(game.player2),
  };
};

const resolveSideIds = (
  item: LiveSessionItem,
  ref: CuescoTableRef,
): { aId: string | null; bId: string | null } => {
  const itemAName = normalizeName(item.state.playerAName);
  const refAName = normalizeName(ref.playerAName);
  const refBName = normalizeName(ref.playerBName);

  // Το webtables HTML και το mobile feed μπορεί να έχουν αντίστροφη σειρά παικτών.
  if (itemAName && refBName && itemAName === refBName) {
    return { aId: ref.playerBId, bId: ref.playerAId };
  }
  if (itemAName && refAName && itemAName !== refAName && ref.playerBName) {
    const itemBName = normalizeName(item.state.playerBName);
    if (itemBName && itemBName === refAName) return { aId: ref.playerBId, bId: ref.playerAId };
  }
  return { aId: ref.playerAId, bId: ref.playerBId };
};

/**
 * Γεμίζει `current` (ποιος παίζει) + `runA/runB` & `liveRunA/liveRunB` (τρέχον σερί)
 * στα items του Five&Six. Αν κάτι αποτύχει, το item μένει όπως ήταν.
 */
export const enrichItemsWithCuescoBoardState = async (
  items: LiveSessionItem[],
  competitionIdx: string,
): Promise<LiveSessionItem[]> => {
  if (items.length === 0) return items;

  const refs = await fetchCuescoTableRefs(competitionIdx);
  if (refs.size === 0) return items;

  const matchIdByTable = new Map<string, string>();
  for (const [tableNumber, ref] of refs.entries()) {
    if (ref.matchId) matchIdByTable.set(tableNumber, ref.matchId);
  }
  if (matchIdByTable.size === 0) return items;

  const uniqueMatchIds = Array.from(new Set(matchIdByTable.values()));
  const states = await Promise.all(uniqueMatchIds.map((matchId) => fetchCuescoBoardState(matchId)));
  const stateByMatchId = new Map<string, CuescoBoardState>();
  uniqueMatchIds.forEach((matchId, index) => {
    const state = states[index];
    if (state) stateByMatchId.set(matchId, state);
  });
  if (stateByMatchId.size === 0) return items;

  return items.map((item) => {
    const tableNumber =
      tableNumberFromLabel(item.state.tableName) || tableNumberFromLabel(item.screenId);
    const matchId = tableNumber ? matchIdByTable.get(tableNumber) : null;
    if (!matchId) return item;

    const board = stateByMatchId.get(matchId);
    const ref = refs.get(tableNumber);
    if (!board || !ref) return item;

    const { aId, bId } = resolveSideIds(item, ref);
    const p1IsA = aId && board.player1.id ? aId === board.player1.id : true;
    const playerA = p1IsA ? board.player1 : board.player2;
    const playerB = p1IsA ? board.player2 : board.player1;

    const current: "A" | "B" | undefined =
      board.currentPlayerId && playerA.id && board.currentPlayerId === playerA.id
        ? "A"
        : board.currentPlayerId && playerB.id && board.currentPlayerId === playerB.id
          ? "B"
          : undefined;

    return {
      ...item,
      state: {
        ...item.state,
        runA: playerA.run,
        runB: playerB.run,
        liveRunA: playerA.run,
        liveRunB: playerB.run,
        current,
      },
    };
  });
};
