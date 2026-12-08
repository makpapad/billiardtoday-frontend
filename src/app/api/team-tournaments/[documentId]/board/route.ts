import { NextResponse } from "next/server";

import { SERVER_API_URL } from "@/lib/api";
import {
  fetchTeamTournamentDetail,
  type ComputedStandingRow,
  type TeamSetPlayer,
  type TeamTournamentDetail,
} from "@/lib/teamTournaments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Συμπτυγμένο «board» ενός ομαδικού (διασυλλογικού) τουρνουά για γρήγορο client render.
 *
 * Η σελίδα `/tournaments/team/[slug]` παράγει ~378 KB HTML από ~130 KB raw JSON της Strapi
 * (80 αγώνες × 4 boards, με πλήρη ονόματα παικτών). Εδώ ξαναχρησιμοποιούμε το ΙΔΙΟ
 * `fetchTeamTournamentDetail` — ίδια δεδομένα, ίδια βαθμολογία, ίδια σειρά — και πετάμε
 * ό,τι δεν χρειάζεται για πίνακες: τα ονόματα των ομάδων γράφονται μία φορά (`teams`) και
 * παντού αλλού μπαίνει ο δείκτης τους· τα boards γίνονται επίπεδες πλειάδες.
 *
 * Σχήμα v1:
 *   { v: 1,
 *     t: { id, title, div, season, teamSize, format, game, q },
 *     teams: [name…],
 *     groups: [{ k, n, t: [teamIndex…] }],
 *     standings: { [groupKey]: [[rank, teamIndex, mp, w, d, l, fp, fa, diff, avg, pts]…] },
 *     m: [[round, groupKey, homeIdx, awayIdx, homePts, awayPts, status, date, boards]…],
 *     qual?: ίδιο με το `standings`, μόνο όταν η διοργάνωση ορίζει κατάταξη πριν τα play-off }
 *   boards = [[boardIndex, homePoints, awayPoints, result, homePlayerName, awayPlayerName]…]
 *
 * Από την v1 (ίδιο `v`, προσθήκη στο τέλος της πλειάδας): τα δύο τελευταία στοιχεία του board
 * είναι τα ονόματα των παικτών — ελληνικό `full_name`, αλλιώς `full_name_en`, αλλιώς `null`.
 * Η θέση 0-3 μένει ως έχει, ώστε όσοι διαβάζουν μόνο τα πρώτα τέσσερα να μη σπάσουν.
 *
 * `homePts`/`awayPts` του αγώνα = πόντοι boards (το «6-2» της σελίδας), όχι βαθμοί ομάδας·
 * οι βαθμοί είναι το `pts` της κατάταξης. Το `avg` είναι στρογγυλεμένο στις 3 δεκαδικές,
 * όπως το δείχνει ο πίνακας, και το `date` κομμένο σε `YYYY-MM-DD`.
 */

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
};

const jsonError = (status: number, error: string, message: string) =>
  NextResponse.json(
    { ok: false, error, message },
    { status, headers: { "Cache-Control": "no-store" } },
  );

/** Το `avg` του πίνακα βγαίνει με `toFixed(3)` — κρατάμε αριθμό, όχι string, με ίδια ακρίβεια. */
const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/**
 * Όνομα παίκτη board: προτιμά το ελληνικό `full_name`, αλλιώς το `full_name_en`.
 * `null` όταν ο παίκτης δεν έχει δηλωθεί (π.χ. προγραμματισμένος αγώνας) — ώστε ο client
 * να ξεχωρίζει «δεν υπάρχει όνομα» από «κενό όνομα».
 */
const playerNameOf = (player: TeamSetPlayer | null): string | null => {
  if (!player) return null;
  const name = (player.national ?? "").trim() || (player.international ?? "").trim();
  return name || null;
};

/**
 * Η σεζόν της διοργάνωσης. Το `config.season` είναι εύρος («2026-2027»), που το
 * `Number()` του normalizer το κάνει `null` — γι' αυτό διαβάζουμε και το raw config.
 */
const seasonLabelOf = (detail: TeamTournamentDetail): string | null => {
  if (detail.summary.season !== null) return String(detail.summary.season);
  const config = detail.summary.config ?? {};
  if (typeof config.season === "string" && config.season.trim()) return config.season.trim();
  const start = config.seasonStart;
  if (typeof start === "number" && Number.isFinite(start)) return `${start}-${start + 1}`;
  return null;
};

/** Κατάταξη σε πλειάδες, με δείκτη ομάδας αντί για όνομα (η σειρά των γραμμών μένει ως έχει). */
const toIndexedStandings = (
  byGroup: Record<string, ComputedStandingRow[]>,
  indexOf: (teamId: number | null, teamName: string) => number,
): Record<string, number[][]> =>
  Object.fromEntries(
    Object.entries(byGroup).map(([groupKey, rows]) => [
      groupKey,
      rows.map((row, position) => [
        position + 1,
        indexOf(row.teamId, row.teamName),
        row.matchesPlayed,
        row.wins,
        row.draws,
        row.losses,
        row.framesFor,
        row.framesAgainst,
        row.frameDiff,
        round3(row.avg),
        row.leaguePoints,
      ]),
    ]),
  );

const buildBoardPayload = (detail: TeamTournamentDetail) => {
  const teams: string[] = [];
  const indexById = new Map<number, number>();
  const indexByName = new Map<string, number>();

  // Πρώτα κατά σειρά ομίλων (όπως τα δίνει το Strapi: group_key asc), ώστε το `teams` να
  // είναι σταθερό. Οι ομάδες που τυχόν λείπουν από τους ομίλους (π.χ. μόνο σε play-off)
  // προστίθενται όταν τις συναντήσουμε σε κατάταξη/αγώνα.
  const indexOf = (teamId: number | null, teamName: string): number => {
    if (teamId !== null) {
      const known = indexById.get(teamId);
      if (known !== undefined) return known;
    }
    const byName = indexByName.get(teamName);
    if (byName !== undefined) {
      if (teamId !== null) indexById.set(teamId, byName);
      return byName;
    }
    const index = teams.push(teamName) - 1;
    indexByName.set(teamName, index);
    if (teamId !== null) indexById.set(teamId, index);
    return index;
  };

  const groups = detail.groups.map((group) => ({
    k: group.groupKey,
    n: group.title ?? group.groupKey,
    t: group.teams.map((team) => indexOf(team.id, team.name)),
  }));

  const standings = toIndexedStandings(detail.standingsByGroup, indexOf);
  const qual = detail.qualificationStandings
    ? toIndexedStandings(detail.qualificationStandings, indexOf)
    : null;

  const matches = detail.matches.map((match) => [
    match.round,
    match.groupKey,
    indexOf(match.homeTeamId, match.homeTeamName),
    indexOf(match.awayTeamId, match.awayTeamName),
    match.computed.homeBoardPoints,
    match.computed.awayBoardPoints,
    match.status,
    match.matchDate ? match.matchDate.slice(0, 10) : null,
    match.sets.map((set, position) => [
      set.boardIndex ?? position + 1,
      set.homePoints ?? 0,
      set.awayPoints ?? 0,
      set.result ?? "",
      playerNameOf(set.homePlayer),
      playerNameOf(set.awayPlayer),
    ]),
  ]);

  const summary = detail.summary;
  // Το `summary.gameType` διαβάζει `config.game_type`, αλλά οι διοργανώσεις της ΕΟΑΑ το
  // γράφουν `config.gameType` (camelCase) — γι' αυτό το fallback.
  const rawGameType = (summary.config ?? {}).gameType;

  return {
    v: 1,
    t: {
      // Το numeric id δεν υπάρχει στο summary — η ταυτότητα της διοργάνωσης είναι το documentId.
      id: summary.documentId,
      title: summary.title,
      div: summary.divisionName,
      season: seasonLabelOf(detail),
      teamSize: summary.teamSize,
      format: summary.formatType,
      game: summary.gameType ?? (typeof rawGameType === "string" ? rawGameType : null),
      q: summary.qualifyPerGroup,
    },
    teams,
    groups,
    standings,
    m: matches,
    ...(qual ? { qual } : {}),
  };
};

/**
 * Μόνο για τη διάκριση 404/502 όταν το detail βγει `null`: το `fetchPublic` του lib
 * επιστρέφει `null` και για «δεν υπάρχει» και για «δεν απάντησε», εδώ κοιτάμε το status.
 */
const probeStatus = async (documentId: string): Promise<number | null> => {
  const token = (process.env.STRAPI_API_TOKEN ?? "").trim();
  try {
    const response = await fetch(
      `${SERVER_API_URL}/api/team-tournaments/${encodeURIComponent(documentId)}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    return response.status;
  } catch {
    return null;
  }
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const { documentId } = await context.params;
  const id = String(documentId ?? "").trim();
  if (!id) return jsonError(404, "TOURNAMENT_NOT_FOUND", "Το documentId λείπει.");

  let detail: TeamTournamentDetail | null;
  try {
    detail = await fetchTeamTournamentDetail(id);
  } catch {
    detail = null;
  }

  if (!detail) {
    const status = await probeStatus(id);
    if (status === 404) {
      return jsonError(404, "TOURNAMENT_NOT_FOUND", "Δεν βρέθηκε ομαδικό τουρνουά με αυτό το documentId.");
    }
    return jsonError(502, "STRAPI_UNAVAILABLE", "Τα δεδομένα του τουρνουά δεν είναι διαθέσιμα αυτή τη στιγμή.");
  }

  return NextResponse.json(buildBoardPayload(detail), { headers: CACHE_HEADERS });
}
