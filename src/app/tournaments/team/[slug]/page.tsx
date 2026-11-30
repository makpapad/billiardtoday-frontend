import type { Metadata } from "next";

import { TeamTournamentPage } from "@/components/teamTournaments/TeamTournamentPage";
import { buildPageMetadata } from "@/lib/pageMetadata";
import {
  buildTeamTournamentSlug,
  resolveTeamTournamentBySlug,
} from "@/lib/teamTournaments";

// Ζωντανό render: το κύριο component διαβάζει `useSearchParams()`, άρα σε static/ISR
// το HTML θα έβγαινε κενό (CSR bailout). Το SEO περιεχόμενο χάνεται — μένει dynamic.

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const summary = await resolveTeamTournamentBySlug(slug);
  if (!summary) {
    return buildPageMetadata({
      title: "Team Tournament",
      description: "Team tournament details.",
      path: `/tournaments/team/${slug}`,
    });
  }
  // Canonical ΠΑΝΤΑ στη σωστή μορφή του slug — ακόμη κι αν κάποιος φτάσει με παλιό.
  const canonicalSlug = buildTeamTournamentSlug(summary);
  return buildPageMetadata({
    title: summary.title,
    description: `Team tournament ${summary.title}${
      summary.divisionName ? ` — ${summary.divisionName}` : ""
    }: groups, matches, and standings.`,
    path: `/tournaments/team/${canonicalSlug}`,
  });
}

export default async function TeamTournamentPageRoute({ params }: Props) {
  const { slug } = await params;
  return <TeamTournamentPage slug={slug} />;
}