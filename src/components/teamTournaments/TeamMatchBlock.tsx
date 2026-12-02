"use client";

/**
 * Μία γραμμή αποτελέσματος μέσα στο box της αγωνιστικής:
 *   ομάδες + σκορ, και με κλικ ανοίγουν τα αναλυτικά
 *   (στατιστικά ομάδων Π/ΣΤ/Σέρι/Επιμ./Μ.Ο./Βαθ. + αγώνες ανά αθλητή).
 *
 * Το πλαίσιο της αγωνιστικής (και οι όμιλοι μέσα του) ζουν στο TeamGroupResults.
 */

import { useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import type { RoundHighlights } from "@/lib/teamTournamentStats";
import { playerIdentityKey } from "@/lib/playerNameVariant";
import {
  boardPointsOf,
  tableCoefficient,
  tableSizeLabel,
  formatAvg,
  isForfeitBoard,
  type NormalizedTeamMatch,
  type TeamMatchSet,
  type TeamSetPlayer,
  type TeamTournamentSummary,
} from "@/lib/teamTournaments";
import {
  pickPlayerName,
  playerProfileHref,
  type NameVariant,
} from "@/lib/playerNameVariant";
import {
  teamTournamentLabels,
  type TeamTournamentLabels,
} from "@/lib/teamTournamentLabels";

/** Ελληνικό δεκαδικό κόμμα στους μέσους όρους (0,300 αντί για 0.300). */
const comma = (value: string): string => value.replace(".", ",");

const statusLabel = (status: string, labels: TeamTournamentLabels): string => {
  const key = String(status ?? "").toLowerCase();
  if (key === "completed") return labels.statusCompleted;
  if (key === "scheduled") return labels.statusScheduled;
  return status || "—";
};

export const isCompletedMatch = (match: NormalizedTeamMatch): boolean =>
  match.status === "completed" ||
  (match.computed.boardCount > 0 &&
    (match.computed.homeBoardPoints > 0 || match.computed.awayBoardPoints > 0));

/**
 * Το όνομα του αθλητή στη γραμμή του αγώνα: σύνδεσμος προς το προφίλ όταν έχουμε
 * ταυτότητα, αλλιώς σκέτο κείμενο (ποτέ σπασμένος σύνδεσμος).
 */
const SetPlayerName = ({
  player,
  variant,
  className,
}: {
  player: TeamSetPlayer | null;
  variant: NameVariant;
  className?: string;
}) => {
  const name = pickPlayerName(player, variant) || "—";
  const href = playerProfileHref(player, name);
  if (!href) return <span className={className}>{name}</span>;
  return (
    <Link
      href={href}
      className={clsx(
        className,
        "text-sky-800 underline decoration-sky-300 underline-offset-2 hover:text-sky-950",
      )}
    >
      {name}
    </Link>
  );
};

export function TeamMatchRow({
  match,
  summary,
  emphasized = false,
  revealToken = 0,
  roundMarks = null,
}: {
  match: NormalizedTeamMatch;
  summary: TeamTournamentSummary | null;
  /**
   * Τα «καλύτερα» της αγωνιστικής: οι αθλητές/ομάδες που τα πέτυχαν παίρνουν ένδειξη
   * στη γραμμή τους μέσα στα αναλυτικά.
   */
  roundMarks?: RoundHighlights | null;
  /** Είναι ο αγώνας που κοιτάζει τώρα ο επισκέπτης — τονίζεται (και στη βαθμολογία δεξιά). */
  emphasized?: boolean;
  /**
   * Σήμα «άνοιξε αυτόν τον αγώνα» από τα «καλύτερα της αγωνιστικής»: κάθε αύξηση του
   * token ανοίγει τη γραμμή (χωρίς να ξανακλείνει ό,τι άνοιξε ο χρήστης).
   */
  revealToken?: number;
}) {
  const [open, setOpen] = useState(false);
  const [seenRevealToken, setSeenRevealToken] = useState(revealToken);
  if (revealToken !== seenRevealToken) {
    setSeenRevealToken(revealToken);
    if (revealToken > 0) setOpen(true);
  }
  const completed = isCompletedMatch(match);
  /** Χωρίς αποτέλεσμα δεν υπάρχει ανάλυση — η γραμμή μένει κλειστή (μόνο το ζευγάρι). */
  const fixtureOnly = !completed;
  const biathlon = summary?.config?.mode === "biathlon";
  const nameVariant: NameVariant = summary?.nameVariant ?? "international";
  /** Γλώσσα ετικετών της διοργάνωσης — από το summary, ίδιο πέρασμα με το `nameVariant`. */
  const labels = teamTournamentLabels(summary?.labelLocale);
  /** Οι ενδείξεις που παίρνει ο αθλητής αυτής της πλευράς (καλύτερος παίκτης / καλύτερο σέρι). */
  const marksForPlayer = (player: TeamSetPlayer | null): string[] => {
    const key = playerIdentityKey(player, nameVariant);
    if (!key) return [];
    const marks: string[] = [];
    if (roundMarks?.bestPlayer?.playerKey === key) marks.push(labels.markBestPlayer);
    if (roundMarks?.bestRun?.playerKey === key && roundMarks.bestRun.run > 0) {
      marks.push(labels.markRun(roundMarks.bestRun.run));
    }
    return marks;
  };
  const markChip = (label: string) => (
    <span
      key={label}
      className="ml-1.5 inline-flex shrink-0 items-center rounded px-1.5 py-[1px] text-[9px] font-extrabold tracking-[0.06em] text-sky-900 bg-sky-100 ring-1 ring-sky-200"
    >
      {label}
    </span>
  );
  const c = match.computed;

  const homePoints = c.homeTeamPoints;
  const awayPoints = c.awayTeamPoints;
  const homeWon = completed && homePoints > awayPoints;
  const awayWon = completed && awayPoints > homePoints;

  const teamAvg = (points: number, carom: number, innings: number): string =>
    comma(biathlon ? formatAvg(carom, innings, true) : formatAvg(points, innings));

  /**
   * Πόντοι ομάδας με τους πόντους των boards σε μικρότερο τραπέζι μετατρεπόμενους στο 3,10 m
   * (FFB 3.2.01 §2: 2,80 m → 0,86). Οι πόντοι που δείχνονται μένουν ως έχουν — αλλάζει μόνο ο Μ.Ο.
   */
  const weightedTeamPoints = (side: "home" | "away"): number => {
    const base = side === "home" ? c.homeTotalPoints : c.awayTotalPoints;
    const delta = match.sets.reduce((sum, set) => {
      const coefficient = tableCoefficient(set.tableSize);
      if (coefficient === 1) return sum;
      const points = (side === "home" ? set.homePoints : set.awayPoints) ?? 0;
      return sum + points * (coefficient - 1);
    }, 0);
    return base + delta;
  };

  const teams: Array<{
    name: string;
    points: number;
    innings: number;
    highRun: number;
    boards: number;
    leaguePoints: number;
    won: boolean;
  }> = [
    {
      name: match.homeTeamName,
      points: c.homeTotalPoints,
      innings: c.homeTotalInnings,
      highRun: c.homeHighRun,
      boards: c.homeBoardPoints,
      leaguePoints: c.homeTeamPoints,
      won: homeWon,
    },
    {
      name: match.awayTeamName,
      points: c.awayTotalPoints,
      innings: c.awayTotalInnings,
      highRun: c.awayHighRun,
      boards: c.awayBoardPoints,
      leaguePoints: c.awayTeamPoints,
      won: awayWon,
    },
  ];

  const caromValues = [c.homeCaromPoints, c.awayCaromPoints];

  // Όλα τα boards «άνευ αγώνα»: δεν υπάρχουν νούμερα αθλητών — μένουν μόνο
  // οι πόντοι αγώνα (Επιμ. 8-0) και οι βαθμοί ομάδας (Βαθ. 2-0).
  const matchForfeit = match.sets.length > 0 && match.sets.every(isForfeitBoard);

  return (
    <div
      className={clsx(
        "border-t border-slate-100 first:border-t-0",
        emphasized && "bg-amber-50 shadow-[inset_3px_0_0_0_#f59e0b]",
      )}
      data-bt-match-key={match.documentId || String(match.id ?? "")}
    >
      {/* Η γραμμή με τις δύο ομάδες + σκορ μένει κολλημένη ΚΑΤΩ από την κεφαλίδα της
          αγωνιστικής (104px + 42px ύψος κεφαλίδας = 146px· 89px + 42px = 131px στο
          κινητό) όσο διαρκούν τα αναλυτικά — τη σπρώχνει έξω ο επόμενος αγώνας.
          Χρειάζεται αδιαφανές φόντο, αλλιώς φαίνονται τα νούμερα από κάτω. */}
      <div
        role={fixtureOnly ? undefined : "button"}
        tabIndex={fixtureOnly ? undefined : 0}
        aria-expanded={fixtureOnly ? undefined : open}
        onClick={fixtureOnly ? undefined : () => setOpen((v) => !v)}
        onKeyDown={
          fixtureOnly
            ? undefined
            : (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setOpen((v) => !v);
                }
              }
        }
        className={clsx(
          "sticky top-[131px] z-10 flex items-center gap-3 px-4 py-2.5 transition lg:top-[146px]",
          fixtureOnly
            ? "cursor-default"
            : "cursor-pointer hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60",
          emphasized
            ? "bg-amber-50 shadow-[inset_3px_0_0_0_#f59e0b]"
            : "bg-white",
          open && "border-b border-slate-200 shadow-[0_4px_10px_rgba(15,23,42,0.08)]",
        )}
      >
        <span
          className={clsx(
            "min-w-0 flex-1 truncate text-right text-[13px]",
            homeWon ? "font-bold text-slate-950" : "font-semibold text-slate-600",
          )}
        >
          {match.homeTeamName}
        </span>
        <span
          className={clsx(
            "shrink-0 rounded-lg px-2 py-0.5 text-[12px] font-extrabold tabular-nums",
            completed ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-400",
          )}
        >
          {completed ? `${c.homeBoardPoints} – ${c.awayBoardPoints}` : "–"}
        </span>
        <span
          className={clsx(
            "min-w-0 flex-1 truncate text-left text-[13px]",
            awayWon ? "font-bold text-slate-950" : "font-semibold text-slate-600",
          )}
        >
          {match.awayTeamName}
        </span>
        {!completed ? (
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
            {statusLabel(match.status, labels)}
          </span>
        ) : null}
        {fixtureOnly ? null : (
          <span
            className={clsx(
              "shrink-0 text-[11px] text-slate-400 transition-transform",
              open && "rotate-180",
            )}
          >
            ▾
          </span>
        )}
      </div>

      {open && !fixtureOnly ? (
        <div className={clsx("pb-2", emphasized ? "bg-amber-50/70" : "bg-slate-50/60")}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#94dcf8] text-slate-950">
                  <th className="px-2 py-1.5 text-left text-[10px] font-bold uppercase tracking-[0.08em]">
                    {labels.colTeam}
                  </th>
                  <th title={labels.tipPoints} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colPointsShort}</th>
                  <th title={labels.tipInnings} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colInningsShort}</th>
                  <th title={labels.tipRun} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colRunShort}</th>
                  <th title={labels.tipBoards} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colBoardsShort}</th>
                  <th title={labels.tipAvg} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colAvgShort}</th>
                  <th title={labels.tipTeamPts} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colPtsShort}</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team, index) => {
                  // Η ομάδα με τον καλύτερο Μ.Ο. της αγωνιστικής τονίζεται στη γραμμή της.
                  const bestAvgTeam = roundMarks?.bestTeam?.name === team.name;
                  return (
                  <tr
                    key={`${team.name}-${index}`}
                    className={
                      emphasized
                        ? index === 0
                          ? "bg-amber-100/70"
                          : "bg-amber-50/80"
                        : bestAvgTeam
                          ? "bg-sky-50/80"
                          : index === 0
                            ? "bg-[#eaf7fe]"
                            : "bg-[#f5fcff]"
                    }
                  >
                    <th
                      scope="row"
                      className={clsx(
                        "max-w-[240px] truncate px-2 py-1.5 text-left text-[12px] font-bold",
                        team.won ? "text-sky-800" : "text-slate-800",
                      )}
                    >
                      {team.name}
                      {bestAvgTeam ? markChip(labels.markBestAvg) : null}
                    </th>
                    <td className="px-2 py-1.5 text-center text-slate-700">{completed && !matchForfeit ? team.points : "—"}</td>
                    <td className="px-2 py-1.5 text-center text-slate-700">{completed && !matchForfeit ? team.innings : "—"}</td>
                    <td className="px-2 py-1.5 text-center text-slate-700">{completed && !matchForfeit ? team.highRun : "—"}</td>
                    <td className="px-2 py-1.5 text-center text-slate-700">{completed ? team.boards : "—"}</td>
                    <td className="px-2 py-1.5 text-center text-slate-700">
                      {completed && !matchForfeit
                        ? teamAvg(weightedTeamPoints(index === 0 ? "home" : "away"), caromValues[index], team.innings)
                        : "—"}
                    </td>
                    <td className="px-2 py-1.5 text-center font-extrabold text-slate-900">
                      {completed ? team.leaguePoints : "—"}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {match.sets.length > 0 ? (
            <div className="mt-1.5 overflow-x-auto">
              <table className="w-full border-collapse text-[11.8px]">
                <thead>
                  <tr className="bg-[#f7c7ac] text-slate-950">
                    <th title={labels.tipRun} className="px-1.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colRunShort}</th>
                    <th title={labels.tipAvg} className="px-1.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colAvgShort}</th>
                    <th title={labels.tipInnings} className="px-1.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colInningsShort}</th>
                    <th className="px-2.5 py-1.5 text-right text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colName}</th>
                    <th title={labels.tipPoints} className="px-1.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colPoints}</th>
                    <th className="w-2" />
                    <th title={labels.tipPoints} className="px-1.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colPoints}</th>
                    <th className="px-2.5 py-1.5 text-left text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colName}</th>
                    <th title={labels.tipInnings} className="px-1.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colInningsShort}</th>
                    <th title={labels.tipAvg} className="px-1.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colAvgShort}</th>
                    <th title={labels.tipRun} className="px-1.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.06em]">{labels.colRunShort}</th>
                  </tr>
                </thead>
                <tbody>
                  {match.sets.map((set, index) => {
                    const bp = boardPointsOf(set);
                    const forfeit = isForfeitBoard(set);
                    const home = set.homePoints ?? 0;
                    const away = set.awayPoints ?? 0;
                    // «Άνευ αγώνα»: 2-0 στο κάθε board, χωρίς ονόματα και νούμερα αθλητών.
                    const shownHome = forfeit ? bp.home : home;
                    const shownAway = forfeit ? bp.away : away;
                    const homeInnings = set.homeInnings ?? 0;
                    const awayInnings = set.awayInnings ?? 0;
                    const caromBoard = Boolean(biathlon && set.boardIndex === 2);
                    const homeMarks = marksForPlayer(set.homePlayer);
                    const awayMarks = marksForPlayer(set.awayPlayer);
                    const rowMarked = homeMarks.length > 0 || awayMarks.length > 0;
                    return (
                      <tr
                        key={set.documentId || `${set.boardIndex}-${index}`}
                        className={
                          emphasized
                            ? index % 2 === 0
                              ? "bg-amber-100/50"
                              : "bg-amber-50/60"
                            : rowMarked
                              ? "bg-sky-50/70"
                              : index % 2 === 0
                                ? "bg-[#f7fbff]"
                                : "bg-white"
                        }
                      >
                        <td className="px-1.5 py-1.5 text-center text-slate-600">{forfeit ? "" : set.homeHighRun ?? 0}</td>
                        <td className="px-1.5 py-1.5 text-center text-slate-600">
                          {forfeit ? "" : comma(formatAvg(home, homeInnings, caromBoard))}
                        </td>
                        <td className="px-1.5 py-1.5 text-center text-slate-600">{forfeit ? "" : homeInnings}</td>
                        <td className="px-2.5 py-1.5 text-right">
                          <SetPlayerName
                            player={set.homePlayer}
                            variant={nameVariant}
                            className={bp.home === 2 ? "font-bold text-slate-950" : "text-slate-700"}
                          />
                          {homeMarks.map((label) => markChip(label))}
                        </td>
                        <td
                          className={clsx(
                            "px-1.5 py-1.5 text-center font-bold",
                            bp.home === 2 ? "text-teal-700" : "text-slate-800",
                          )}
                        >
                          {shownHome}
                        </td>
                        <td className="px-1 py-1.5 text-center leading-tight text-slate-300">
                          {!forfeit && tableSizeLabel(set.tableSize) ? (
                            <span className="block text-[9px] font-semibold text-slate-400">
                              {tableSizeLabel(set.tableSize)}
                            </span>
                          ) : null}
                          –
                        </td>
                        <td
                          className={clsx(
                            "px-1.5 py-1.5 text-center font-bold",
                            bp.away === 2 ? "text-teal-700" : "text-slate-800",
                          )}
                        >
                          {shownAway}
                        </td>
                        <td className="px-2.5 py-1.5 text-left">
                          <SetPlayerName
                            player={set.awayPlayer}
                            variant={nameVariant}
                            className={bp.away === 2 ? "font-bold text-slate-950" : "text-slate-700"}
                          />
                          {awayMarks.map((label) => markChip(label))}
                        </td>
                        <td className="px-1.5 py-1.5 text-center text-slate-600">{forfeit ? "" : awayInnings}</td>
                        <td className="px-1.5 py-1.5 text-center text-slate-600">
                          {forfeit ? "" : comma(formatAvg(away, awayInnings, caromBoard))}
                        </td>
                        <td className="px-1.5 py-1.5 text-center text-slate-600">{forfeit ? "" : set.awayHighRun ?? 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
