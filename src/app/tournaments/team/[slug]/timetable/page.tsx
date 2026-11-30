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
    tab: "timetable",
  });
}

export default async function TeamTournamentTimetablePage({ params }: Props) {
  const { slug } = await params;
  return <TeamTournamentPage slug={slug} initialPanel="timetable" />;
}