"use client";

import clsx from "clsx";
import { useMemo, useState } from "react";

import type { NormalizedTeamMatch, TeamTournamentSummary } from "@/lib/teamTournaments";
import { TeamKnockoutMatchModal } from "./TeamKnockoutMatchModal";

/**
 * Πυραμίδα (δέντρο) νοκ-άουτ για ομαδικά τουρνουά.
 *
 * Σχεδιάζεται με απόλυτη θέση + SVG connectors, όπως το `SingleElimBracket` των ατομικών
 * διοργανώσεων, ώστε το ομαδικό play-off να μη φαίνεται σαν τρεις άσχετες στήλες καρτών:
 * κάθε ζευγάρι ενώνεται με γραμμή με τον αγώνα στον επόμενο γύρο.
 *
 * Κάθε κόμβος δείχνει τους **συνολικούς πόντους και τις στεκιές** όλης της σειράς και με
 * κλικ ανοίγει modal με τα αναλυτικά ανά αγώνα και ανά ζευγάρι αθλητών — ίδια εικόνα με τα
 * αναλυτικά των ομίλων. Οι ομάδες που προκρίνονται γράφονται με πράσινα.
 */

const COLUMN_WIDTH = 250;
const COLUMN_GAP = 30;
const MATCH_HEIGHT = 82;
const MATCH_GAP = 16;
const TOP_OFFSET = 44;
const LEFT_GUTTER = 8;
const BLOCK_HEIGHT = MATCH_HEIGHT + MATCH_GAP;

type RoundDef = {
  key: string;
  label: string;
  /** Ετικέτα κόμβου· δέχεται τον δείκτη του ζευγαριού μέσα στον γύρο. */
  nodeLabel: (pairIndex: number) => string;
};

const ROUNDS: RoundDef[] = [
  { key: "QF", label: "Quarter-finals", nodeLabel: (i) => `QF${i + 1}` },
  { key: "SF", label: "Semi-finals", nodeLabel: (i) => `SF${i + 1}` },
  { key: "F", label: "Final", nodeLabel: () => "FINAL" },
];

/** Ένα ζευγάρι = ένας ή περισσότεροι αγώνες (π.χ. 3 αγώνες εντός/εκτός/εντός). */
type PairNode = {
  id: string;
  label: string;
  homeTeamName: string;
  awayTeamName: string;
  games: NormalizedTeamMatch[];
  homeWins: number;
  awayWins: number;
  /** Σκορ σανίδων όταν υπάρχει ένας μόνο αγώνας. */
  homeBoardPoints: number;
  awayBoardPoints: number;
  hasResult: boolean;
  winnerSide: "home" | "away" | null;
};

const pairKeyOf = (match: NormalizedTeamMatch) =>
  [match.homeTeamName, match.awayTeamName]
    .filter((name) => Boolean(name) && name !== "-")
    .sort()
    .join("|");

const isDecided = (match: NormalizedTeamMatch) =>
  match.status === "completed" ||
  (match.computed.boardCount > 0 &&
    (match.computed.homeBoardPoints > 0 || match.computed.awayBoardPoints > 0));

function buildNodes(roundMatches: NormalizedTeamMatch[], def: RoundDef): PairNode[] {
  // Ομαδοποίηση ανά ζευγάρι: σε σειρά 3 αγώνων και οι 3 ανήκουν στον ίδιο κόμβο.
  const order: string[] = [];
  const buckets = new Map<string, NormalizedTeamMatch[]>();
  roundMatches.forEach((match) => {
    const key = pairKeyOf(match) || `empty-${match.documentId ?? match.id ?? order.length}`;
    if (!buckets.has(key)) {
      buckets.set(key, []);
      order.push(key);
    }
    buckets.get(key)!.push(match);
  });

  return order.map((key, pairIndex) => {
    const games = (buckets.get(key) ?? []).slice().sort((a, b) => {
      const da = a.matchDate ?? "";
      const db = b.matchDate ?? "";
      if (da && db && da !== db) return da.localeCompare(db);
      return (a.round ?? 0) - (b.round ?? 0);
    });
    const first = games[0];
    let homeTeamName = first?.homeTeamName ?? "";
    let awayTeamName = first?.awayTeamName ?? "";
    // Το «εντός/εκτός» αλλάζει ανά αγώνα· ο κόμβος δείχνει το πρώτο ζευγάρι.
    if (homeTeamName === "-" || homeTeamName === "") homeTeamName = "";
    if (awayTeamName === "-" || awayTeamName === "") awayTeamName = "";

    let homeWins = 0;
    let awayWins = 0;
    games.forEach((game) => {
      if (!isDecided(game)) return;
      const hp = game.computed.homeBoardPoints;
      const ap = game.computed.awayBoardPoints;
      if (hp > ap) homeWins += 1;
      else if (ap > hp) awayWins += 1;
    });

    const decided = games.some(isDecided);
    const winnerSide =
      games.length > 1
        ? homeWins > awayWins
          ? "home"
          : awayWins > homeWins
            ? "away"
            : null
        : decided
          ? (first?.computed.homeBoardPoints ?? 0) > (first?.computed.awayBoardPoints ?? 0)
            ? "home"
            : (first?.computed.awayBoardPoints ?? 0) > (first?.computed.homeBoardPoints ?? 0)
              ? "away"
              : null
          : null;

    return {
      id: `${def.key}-${pairIndex}`,
      label: def.nodeLabel(pairIndex),
      homeTeamName,
      awayTeamName,
      games,
      homeWins,
      awayWins,
      homeBoardPoints: games.reduce((sum, g) => sum + g.computed.homeBoardPoints, 0),
      awayBoardPoints: games.reduce((sum, g) => sum + g.computed.awayBoardPoints, 0),
      hasResult: decided,
      winnerSide,
    };
  });
}

function NodeCard({ node, isFinal }: { node: PairNode; isFinal: boolean }) {
  const placeholder = !node.homeTeamName && !node.awayTeamName;

  const row = (name: string, score: number, qualifies: boolean) => (
    <div className="flex items-center gap-2">
      <div
        className={clsx(
          "min-w-0 flex-1 truncate text-[12px] leading-tight",
          qualifies
            ? "font-bold text-emerald-700 dark:text-emerald-400"
            : "font-medium text-gray-600 dark:text-gray-300",
        )}
        title={name}
      >
        {name || <span className="text-gray-400 dark:text-gray-500">—</span>}
      </div>
      <div
        className={clsx(
          "w-[30px] shrink-0 text-right text-[13px] tabular-nums",
          qualifies
            ? "font-bold text-emerald-700 dark:text-emerald-400"
            : "font-semibold text-gray-500 dark:text-gray-400",
        )}
      >
        {node.hasResult ? score : "–"}
      </div>
    </div>
  );

  return (
    <div
      className={clsx(
        "flex h-full flex-col justify-center gap-1.5 rounded-xl border bg-white px-3 py-2 shadow-sm dark:bg-gray-800",
        isFinal
          ? "border-amber-400/70 dark:border-amber-500/50"
          : "border-gray-200 dark:border-gray-700",
      )}
    >
      <div
        className={clsx(
          "text-[10px] font-bold uppercase tracking-[0.16em]",
          isFinal ? "text-amber-600 dark:text-amber-400" : "text-gray-400 dark:text-gray-500",
        )}
      >
        {node.label}
      </div>
      {placeholder ? (
        <div className="text-[12px] text-gray-400 dark:text-gray-500">Νικητής προηγούμενου γύρου</div>
      ) : (
        <>
          {row(node.homeTeamName, node.homeBoardPoints, node.winnerSide === "home")}
          {row(node.awayTeamName, node.awayBoardPoints, node.winnerSide === "away")}
        </>
      )}
    </div>
  );
}

export function TeamKnockoutBracket({
  matches,
  summary,
}: {
  matches: NormalizedTeamMatch[];
  summary: TeamTournamentSummary | null;
}) {
  const [openNode, setOpenNode] = useState<PairNode | null>(null);

  const rounds = useMemo(
    () =>
      ROUNDS.map((def) => ({
        def,
        nodes: buildNodes(
          matches.filter((m) => m.groupKey === def.key),
          def,
        ),
      })).filter((round) => round.nodes.length > 0),
    [matches],
  );

  const layout = useMemo(() => {
    const positions = new Map<string, { left: number; top: number; roundIndex: number }>();
    rounds.forEach((round, roundIndex) => {
      const spacing = Math.pow(2, roundIndex);
      round.nodes.forEach((node, index) => {
        positions.set(node.id, {
          left: LEFT_GUTTER + roundIndex * (COLUMN_WIDTH + COLUMN_GAP),
          top: TOP_OFFSET + index * spacing * BLOCK_HEIGHT + ((spacing - 1) * BLOCK_HEIGHT) / 2,
          roundIndex,
        });
      });
    });
    return positions;
  }, [rounds]);

  const connectors = useMemo(() => {
    const items: { id: string; path: string }[] = [];
    rounds.forEach((round, roundIndex) => {
      const next = rounds[roundIndex + 1];
      if (!next) return;
      round.nodes.forEach((node, index) => {
        const target = next.nodes[Math.floor(index / 2)];
        if (!target) return;
        const a = layout.get(node.id);
        const b = layout.get(target.id);
        if (!a || !b) return;
        const xStart = a.left + COLUMN_WIDTH;
        const xEnd = b.left;
        const xMid = (xStart + xEnd) / 2;
        const yStart = a.top + MATCH_HEIGHT / 2;
        const yEnd = b.top + MATCH_HEIGHT / 2;
        items.push({ id: `${node.id}->${target.id}`, path: `M ${xStart} ${yStart} H ${xMid} V ${yEnd} H ${xEnd}` });
      });
    });
    return items;
  }, [layout, rounds]);

  if (rounds.length === 0) {
    return <div className="text-sm text-gray-500 dark:text-gray-400">Δεν υπάρχουν αγώνες τελικής φάσης.</div>;
  }

  const firstRoundCount = rounds[0]?.nodes.length ?? 0;
  const totalWidth =
    LEFT_GUTTER + rounds.length * COLUMN_WIDTH + Math.max(0, rounds.length - 1) * COLUMN_GAP + 8;
  const totalHeight =
    TOP_OFFSET + Math.max(1, firstRoundCount) * BLOCK_HEIGHT + MATCH_HEIGHT - MATCH_GAP;

  return (
    <>
      <div className="overflow-x-auto">
      <div className="relative" style={{ width: totalWidth, minWidth: totalWidth, height: totalHeight }}>
        <svg
          className="pointer-events-none absolute inset-0 text-gray-300 dark:text-gray-600"
          width={totalWidth}
          height={totalHeight}
          aria-hidden
        >
          {connectors.map((connector) => (
            <path
              key={connector.id}
              d={connector.path}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
            />
          ))}
        </svg>

        {rounds.map((round, roundIndex) => (
          <div
            key={round.def.key}
            className="absolute text-center text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500 dark:text-gray-400"
            style={{
              left: LEFT_GUTTER + roundIndex * (COLUMN_WIDTH + COLUMN_GAP),
              top: 0,
              width: COLUMN_WIDTH,
            }}
          >
            {round.def.label}
          </div>
        ))}

        {rounds.map((round) =>
          round.nodes.map((node) => {
            const pos = layout.get(node.id);
            if (!pos) return null;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setOpenNode(node)}
                className="absolute rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
                style={{ left: pos.left, top: pos.top, width: COLUMN_WIDTH, height: MATCH_HEIGHT }}
                aria-label={`${node.label}: ${node.homeTeamName} – ${node.awayTeamName}`}
              >
                <NodeCard node={node} isFinal={round.def.key === "F"} />
              </button>
            );
          }),
        )}
      </div>
      {summary?.config?.mode === "biathlon" ? (
        <div className="mt-3 text-center text-[11px] text-gray-400 dark:text-gray-500">
          Scores are TOT (5-Pins + 3-Cushion). Winner decided by total points.
        </div>
      ) : null}
    </div>
    {openNode ? (
      <TeamKnockoutMatchModal
        nodeLabel={openNode.label}
        homeTeamName={openNode.homeTeamName}
        awayTeamName={openNode.awayTeamName}
        games={openNode.games}
        summary={summary}
        onClose={() => setOpenNode(null)}
      />
    ) : null}
  </>
  );
}
