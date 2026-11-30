import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { TeamTournamentPage } from "@/components/teamTournaments/TeamTournamentPage";
import {
  buildTeamTournamentSlug,
  resolveTeamTournamentBySlug,
} from "@/lib/teamTournaments";
import { buildTeamTournamentTabMetadata } from "@/lib/teamTournamentSeo";

/**
 * Μία αγωνιστική ως ξεχωριστή διεύθυνση (`/tournaments/team/<slug>/round/5`).
 *
 * ΓΙΑΤΙ: χωρίς URL, οι αγωνιστικές ήταν JavaScript κουμπιά — η Google έβλεπε μόνο
 * την προεπιλεγμένη (την τελευταία παιγμένη) και τίποτα άλλο. Τώρα κάθε γύρος έχει
 * δικό του title, περιγραφή, canonical και σύνδεσμο από τα νούμερα της σελίδας.
 */

type Props = {
  params: Promise<{ slug: string; round: string }>;
};

const parseRound = (value: string): number | null => {
  if (!/^\d{1,3}$/.test(value)) return null;
  const round = Number(value);
  return Number.isFinite(round) && round > 0 ? round : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, round: roundParam } = await params;
  const round = parseRound(roundParam);
  const summary = await resolveTeamTournamentBySlug(slug);

  if (!summary || round === null) {
    return { title: "Round not found" };
  }

  return buildTeamTournamentTabMetadata({
    summary,
    canonicalSlug: buildTeamTournamentSlug(summary),
    tab: "round",
    round,
  });
}

export default async function TeamTournamentRoundPage({ params }: Props) {
  const { slug, round: roundParam } = await params;
  const round = parseRound(roundParam);
  if (round === null) notFound();

  return <TeamTournamentPage slug={slug} initialRound={round} />;
}