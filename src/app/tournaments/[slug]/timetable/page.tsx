import type { Metadata } from "next";

import { TournamentPageShell } from "@/components/tournaments/TournamentPageShell";
import { buildPageMetadata } from "@/lib/pageMetadata";
import { buildTournamentSlug, resolveTournamentEventSummary } from "@/lib/tournaments";

/**
 * Το πρόγραμμα ενός ατομικού τουρνουά ως ξεχωριστή διεύθυνση.
 *
 * ΓΙΑΤΙ: το «Time Table» ήταν κουμπί που άλλαζε κατάσταση στη σελίδα — η Google δεν
 * έβλεπε καθόλου το πρόγραμμα, ούτε μπορούσε να το δείξει σε αναζήτηση. Εδώ αποκτά
 * δικό του title, περιγραφή και canonical, ενώ το Live μένει ανέγγιχτο.
 */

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
    title: `${summary.title}: time table`,
    description: `Schedule of ${summary.title}: every match by stage, date and table, with the published results.`,
    path: `/tournaments/${canonicalSlug}/timetable` as `/${string}`,
  });
}

export default async function TournamentTimetablePage({ params, searchParams }: Props) {
  const { slug } = await params;
  return (
    <TournamentPageShell
      slug={slug}
      searchParams={searchParams ? await searchParams : {}}
      initialPanel="timetable"
    />
  );
}