import { buildPageMetadata } from "@/lib/pageMetadata";
import type { TeamTournamentSummary } from "@/lib/teamTournaments";

/**
 * Metadata για τις καρτέλες μιας ομαδικής διοργάνωσης.
 *
 * ΓΙΑΤΙ: η Google δείχνει διαφορετικό τίτλο για κάθε σελίδα. Χωρίς δικό τους title
 * και description, οι καρτέλες θα εμφανίζονταν όλες ως αντίγραφα της κύριας και δεν
 * θα είχαν λόγο να μπουν στο ευρετήριο.
 */

export type TeamTournamentTab =
  | "round"
  | "standings"
  | "teams"
  | "statistics"
  | "timetable"
  | "info";

const TAB_LABEL: Record<TeamTournamentTab, string> = {
  round: "Round",
  standings: "Final standings",
  teams: "Teams & squads",
  statistics: "Statistics",
  timetable: "Time table",
  info: "Info",
};

export function buildTeamTournamentTabMetadata({
  summary,
  canonicalSlug,
  tab,
  round,
}: {
  summary: TeamTournamentSummary;
  canonicalSlug: string;
  tab: TeamTournamentTab;
  round?: number;
}): ReturnType<typeof buildPageMetadata> {
  const title = summary.title;
  const division = summary.divisionName ? ` — ${summary.divisionName}` : "";
  const base = `/tournaments/team/${canonicalSlug}`;

  if (tab === "round" && typeof round === "number") {
    return buildPageMetadata({
      title: `${title}: round ${round} results`,
      description: `Round ${round} of ${title}${division}: every match with scores, tables and the group standings.`,
      path: `${base}/round/${round}` as `/${string}`,
    });
  }

  const description: Record<Exclude<TeamTournamentTab, "round">, string> = {
    standings: `Final standings of ${title}${division}: positions, points, average and goal difference for every team.`,
    teams: `Every team and squad of ${title}${division} with the full player rosters.`,
    statistics: `Team and player statistics of ${title}${division}: averages, best runs and match records.`,
    timetable: `Schedule of ${title}${division}: when each match is played, by round and table.`,
    info: `Information about ${title}${division}: format, dates, organiser and venue.`,
  };

  const path =
    tab === "standings"
      ? `${base}/standings`
      : tab === "teams"
        ? `${base}/teams`
        : tab === "statistics"
          ? `${base}/statistics`
          : tab === "timetable"
            ? `${base}/timetable`
            : `${base}/info`;

  return buildPageMetadata({
    title: `${title}: ${TAB_LABEL[tab]}`,
    description: description[tab as Exclude<TeamTournamentTab, "round">],
    path: path as `/${string}`,
  });
}