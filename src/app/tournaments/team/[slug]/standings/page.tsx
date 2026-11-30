import type { Metadata } from "next";

import { TeamTournamentPage } from "@/components/teamTournaments/TeamTournamentPage";
import {
  buildTeamTournamentSlug,
  resolveTeamTournamentBySlug,
} from "@/lib/teamTournaments";
import { buildTeamTournamentTabMetadata } from "@/lib/teamTournamentSeo";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const summary = await resolveTeamTournamentBySlug(slug);
  if (!summary) return { title: "Team tournament not found" };
  return buildTeamTournamentTabMetadata({
    summary,
    canonicalSlug: buildTeamTournamentSlug(summary),
    tab: "standings",
  });
}

export default async function TeamTournamentStandingsPage({ params }: Props) {
  const { slug } = await params;
  // Ο πίνακας βαθμολογίας των ομίλων — όχι το (συχνά κενό) πλαίσιο «Final standings»,
  // που γεμίζει μόνο όταν ολοκληρωθεί η τελική φάση.
  return (
    <TeamTournamentPage slug={slug} initialPanel="tournament" initialView="ranking" />
  );
}