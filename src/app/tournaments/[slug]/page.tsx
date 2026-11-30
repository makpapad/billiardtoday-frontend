import type { Metadata } from "next";

import { TournamentPageShell } from "@/components/tournaments/TournamentPageShell";
import { resolveTournamentEventSummary } from "@/lib/tournaments";
import {
  buildTournamentShareMetadata,
  resolveMatchResultVersion,
} from "@/lib/tournamentShareMetadata";

// Ζωντανό render: το κύριο component διαβάζει `useSearchParams()`, άρα σε static/ISR
// το HTML θα έβγαινε κενό (CSR bailout). Το SEO περιεχόμενο χάνεται — μένει dynamic.

type Props = {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const summary = await resolveTournamentEventSummary(slug);

  if (!summary) {
    return buildTournamentShareMetadata(null);
  }

  const resolvedSearchParams = searchParams ? await searchParams : {};
  const stageParam =
    typeof resolvedSearchParams.stage === "string"
      ? resolvedSearchParams.stage
      : null;
  const groupParam =
    typeof resolvedSearchParams.group === "string"
      ? resolvedSearchParams.group
      : null;
  const matchParam =
    typeof resolvedSearchParams.match === "string"
      ? resolvedSearchParams.match
      : null;

  const matchVersion = await resolveMatchResultVersion(
    summary.documentId,
    matchParam,
  );

  const viewParam =
    typeof resolvedSearchParams.view === "string" ? resolvedSearchParams.view : null;
  const liveToken =
    typeof resolvedSearchParams.t === "string" ? resolvedSearchParams.t : null;

  return buildTournamentShareMetadata(summary, {
    stage: stageParam,
    group: groupParam,
    match: matchParam,
    matchVersion,
    // `?view=live` → η κάρτα δείχνει τις ανοιχτές σειρές τη στιγμή του scrape.
    live: viewParam === "live",
    liveToken,
  });
}

export default async function TournamentPage({ params, searchParams }: Props) {
  const { slug } = await params;
  return (
    <TournamentPageShell
      slug={slug}
      searchParams={searchParams ? await searchParams : {}}
    />
  );
}