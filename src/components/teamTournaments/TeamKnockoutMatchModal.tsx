"use client";

/**
 * Αναλυτικά τελικής φάσης (νοκ-άουτ) ανά ζευγάρι ομάδων.
 *
 * Στους ομίλους τα αναλυτικά ανοίγουν μέσα στη σελίδα (TeamMatchRow). Στην πυραμίδα δεν
 * χωράει κάτι τέτοιο, γι' αυτό ο κόμβος ανοίγει αυτό το modal: ένα μπλοκ ανά αγώνα της
 * σειράς (3 αγώνες εντός/εκτός/εντός), με τους συνολικούς πόντους/στεκιές ανά ομάδα και
 * τους αγώνες ανά ζευγάρι αθλητών — ίδια νούμερα και ίδιες στήλες με τους ομίλους.
 */

import { useEffect } from "react";
import Link from "next/link";
import clsx from "clsx";
import { X } from "lucide-react";
import {
  boardPointsOf,
  formatAvg,
  isForfeitBoard,
  type NormalizedTeamMatch,
  type TeamSetPlayer,
  type TeamTournamentSummary,
} from "@/lib/teamTournaments";
import { pickPlayerName, playerProfileHref, type NameVariant } from "@/lib/playerNameVariant";
import { teamTournamentLabels } from "@/lib/teamTournamentLabels";

const comma = (value: string): string => value.replace(".", ",");

const isDecided = (match: NormalizedTeamMatch): boolean =>
  match.status === "completed" ||
  (match.computed.boardCount > 0 &&
    (match.computed.homeBoardPoints > 0 || match.computed.awayBoardPoints > 0));

const SetPlayerName = ({
  player,
  variant,
}: {
  player: TeamSetPlayer | null;
  variant: NameVariant;
}) => {
  const name = pickPlayerName(player, variant) || "—";
  const href = playerProfileHref(player, name);
  if (!href) return <span className="text-slate-700">{name}</span>;
  return (
    <Link
      href={href}
      className="text-sky-800 underline decoration-sky-300 underline-offset-2 hover:text-sky-950"
    >
      {name}
    </Link>
  );
};

export function TeamKnockoutMatchModal({
  nodeLabel,
  homeTeamName,
  awayTeamName,
  games,
  summary,
  onClose,
}: {
  nodeLabel: string;
  homeTeamName: string;
  awayTeamName: string;
  games: NormalizedTeamMatch[];
  summary: TeamTournamentSummary | null;
  onClose: () => void;
}) {
  const labels = teamTournamentLabels(summary?.labelLocale);
  const nameVariant: NameVariant = summary?.nameVariant ?? "international";
  const biathlon = summary?.config?.mode === "biathlon";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  const decided = games.filter(isDecided);
  let homeWins = 0;
  let awayWins = 0;
  decided.forEach((game) => {
    if (game.computed.homeBoardPoints > game.computed.awayBoardPoints) homeWins += 1;
    else if (game.computed.awayBoardPoints > game.computed.homeBoardPoints) awayWins += 1;
  });

  const teamAvg = (points: number, carom: number, innings: number): string =>
    comma(biathlon ? formatAvg(carom, innings, true) : formatAvg(points, innings));

  return (
    <div
      className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="my-4 w-full max-w-4xl rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              {nodeLabel} · {labels.finalRound}
            </div>
            <div className="mt-1 truncate text-[15px] font-bold text-slate-900">
              {homeTeamName} – {awayTeamName}
            </div>
            <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {games.length > 1
                ? `Σειρά ${homeWins}–${awayWins} · ${games.length} αγώνες`
                : games[0]?.matchDate
                  ? new Date(games[0].matchDate).toLocaleDateString("el-GR")
                  : ""}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
            aria-label="Κλείσιμο"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 px-3 py-3 sm:px-4">
          {games.map((game, gameIndex) => {
            const completed = isDecided(game);
            const c = game.computed;
            const forfeit = game.sets.length > 0 && game.sets.every(isForfeitBoard);
            const homeWon = completed && c.homeBoardPoints > c.awayBoardPoints;
            const awayWon = completed && c.awayBoardPoints > c.homeBoardPoints;
            const teams = [
              {
                name: game.homeTeamName,
                points: c.homeTotalPoints,
                innings: c.homeTotalInnings,
                highRun: c.homeHighRun,
                boards: c.homeBoardPoints,
                leaguePoints: c.homeTeamPoints,
                carom: c.homeCaromPoints,
                won: homeWon,
              },
              {
                name: game.awayTeamName,
                points: c.awayTotalPoints,
                innings: c.awayTotalInnings,
                highRun: c.awayHighRun,
                boards: c.awayBoardPoints,
                leaguePoints: c.awayTeamPoints,
                carom: c.awayCaromPoints,
                won: awayWon,
              },
            ];

            return (
              <section key={game.documentId || `${nodeLabel}-${gameIndex}`} className="rounded-xl ring-1 ring-slate-200">
                {games.length > 1 ? (
                  <header className="flex items-center justify-between gap-2 rounded-t-xl bg-slate-100 px-3 py-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-600">
                      Αγώνας {gameIndex + 1} / {games.length}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {completed ? `${c.homeBoardPoints} – ${c.awayBoardPoints}` : labels.statusScheduled}
                    </span>
                  </header>
                ) : null}

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-[12.5px]">
                    <thead>
                      <tr className="bg-[#94dcf8] text-slate-950">
                        <th className="px-2 py-1.5 text-left text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colTeam}</th>
                        <th title={labels.tipPoints} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colPointsShort}</th>
                        <th title={labels.tipInnings} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colInningsShort}</th>
                        <th title={labels.tipRun} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colRunShort}</th>
                        <th title={labels.tipBoards} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colBoardsShort}</th>
                        <th title={labels.tipAvg} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colAvgShort}</th>
                        <th title={labels.tipTeamPts} className="px-2 py-1.5 text-center text-[10px] font-bold uppercase tracking-[0.08em]">{labels.colPtsShort}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {teams.map((team, index) => (
                        <tr key={`${team.name}-${index}`} className={index === 0 ? "bg-[#eaf7fe]" : "bg-[#f5fcff]"}>
                          <th
                            scope="row"
                            className={clsx(
                              "max-w-[260px] truncate px-2 py-1.5 text-left text-[12px] font-bold",
                              team.won ? "text-emerald-700" : "text-slate-800",
                            )}
                          >
                            {team.name}
                          </th>
                          <td className="px-2 py-1.5 text-center text-slate-700">{completed && !forfeit ? team.points : "—"}</td>
                          <td className="px-2 py-1.5 text-center text-slate-700">{completed && !forfeit ? team.innings : "—"}</td>
                          <td className="px-2 py-1.5 text-center text-slate-700">{completed && !forfeit ? team.highRun : "—"}</td>
                          <td className="px-2 py-1.5 text-center text-slate-700">{completed ? team.boards : "—"}</td>
                          <td className="px-2 py-1.5 text-center text-slate-700">
                            {completed && !forfeit ? teamAvg(team.points, team.carom, team.innings) : "—"}
                          </td>
                          <td className="px-2 py-1.5 text-center font-extrabold text-slate-900">{completed ? team.leaguePoints : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {game.sets.length > 0 ? (
                  <div className="overflow-x-auto border-t border-slate-200">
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
                        {game.sets.map((set, index) => {
                          const bp = boardPointsOf(set);
                          const boardForfeit = isForfeitBoard(set);
                          const home = set.homePoints ?? 0;
                          const away = set.awayPoints ?? 0;
                          const shownHome = boardForfeit ? bp.home : home;
                          const shownAway = boardForfeit ? bp.away : away;
                          const homeInnings = set.homeInnings ?? 0;
                          const awayInnings = set.awayInnings ?? 0;
                          const caromBoard = Boolean(biathlon && set.boardIndex === 2);
                          return (
                            <tr
                              key={set.documentId || `${set.boardIndex}-${index}`}
                              className={index % 2 === 0 ? "bg-[#f7fbff]" : "bg-white"}
                            >
                              <td className="px-1.5 py-1.5 text-center text-slate-600">{boardForfeit ? "" : set.homeHighRun ?? 0}</td>
                              <td className="px-1.5 py-1.5 text-center text-slate-600">
                                {boardForfeit ? "" : comma(formatAvg(home, homeInnings, caromBoard))}
                              </td>
                              <td className="px-1.5 py-1.5 text-center text-slate-600">{boardForfeit ? "" : homeInnings}</td>
                              <td className="px-2.5 py-1.5 text-right">
                                <SetPlayerName player={set.homePlayer} variant={nameVariant} />
                              </td>
                              <td className={clsx("px-1.5 py-1.5 text-center font-bold", bp.home === 2 ? "text-teal-700" : "text-slate-800")}>
                                {shownHome}
                              </td>
                              <td className="text-center text-slate-300">–</td>
                              <td className={clsx("px-1.5 py-1.5 text-center font-bold", bp.away === 2 ? "text-teal-700" : "text-slate-800")}>
                                {shownAway}
                              </td>
                              <td className="px-2.5 py-1.5 text-left">
                                <SetPlayerName player={set.awayPlayer} variant={nameVariant} />
                              </td>
                              <td className="px-1.5 py-1.5 text-center text-slate-600">{boardForfeit ? "" : awayInnings}</td>
                              <td className="px-1.5 py-1.5 text-center text-slate-600">
                                {boardForfeit ? "" : comma(formatAvg(away, awayInnings, caromBoard))}
                              </td>
                              <td className="px-1.5 py-1.5 text-center text-slate-600">{boardForfeit ? "" : set.awayHighRun ?? 0}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
