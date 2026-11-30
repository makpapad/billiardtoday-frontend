import type { Metadata } from "next";

import { TournamentPageShell } from "@/components/tournaments/TournamentPageShell";
import { buildPageMetadata } from "@/lib/pageMetadata";
import { buildTournamentSlug, resolveTournamentEventSummary } from "@/lib/tournaments";

/** Οι συμμετέχοντες ενός τουρνουά ως ξεχωριστή διεύθυνση (ήταν κουμπί). */

type Props = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const summary = await resolveTournamentEventSummary(slug);
  if (!summary) return { title: "Tournament not found" };

  const canonicalSlug = buildTournamentSlug(
    summary.source === "club_tournament"
      ? summary.canonicalId || summary.tournamentSlug || summary.documentId
      : "",
    summary.title,
    summary.season,
  );

  return buildPageMetadata({
    title: `${summary.title}: participants`,
    description: `Player list of ${summary.title}: every participant with country and club.`,
    path: `/tournaments/${canonicalSlug}/participants` as `/${string}`,
  });
}

export default async function TournamentParticipantsPage({ params, searchParams }: Props) {
  const { slug } = await params;
  return (
    <TournamentPageShell
      slug={slug}
      searchParams={searchParams ? await searchParams : {}}
      initialPanel="participants"
    />
  );
}