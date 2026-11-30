import { notFound } from "next/navigation";

import { TeamTournamentDetailClient } from "@/components/teamTournaments/TeamTournamentDetailClient";
import type {
  PanelKey,
  StageKey,
  ViewKey,
} from "@/components/teamTournaments/TeamTournamentDetailClient";
import { DataMethodologyNote } from "@/components/public/DataMethodologyNote";
import { TeamTournamentSeoSection } from "@/components/public/TeamTournamentSeoSection";
import { federationWebsiteCredit } from "@/lib/dataSource";
import {
  buildTeamTournamentSlug,
  fetchTeamTournamentDetail,
  resolveTeamTournamentBySlug,
} from "@/lib/teamTournaments";
import { resolveTournamentEventSummary } from "@/lib/tournaments";

/**
 * Το σώμα της σελίδας ομαδικής διοργάνωσης — ένα σημείο για όλες τις διαδρομές.
 *
 * ΓΙΑΤΙ ΞΕΧΩΡΙΣΤΟ ΑΡΧΕΙΟ: η κύρια σελίδα και οι καρτέλες (`/round/5`, `/standings`,
 * `/teams`, `/statistics`, `/timetable`, `/info`) δείχνουν το ίδιο περιεχόμενο με
 * άλλη αρχική κατάσταση. Χωρίς κοινό σώμα, κάθε διαδρομή θα αντέγραφε 20 γραμμές
 * και θα απέκλιναν με την πρώτη αλλαγή.
 */
export type TeamTournamentPageProps = {
  slug: string;
  initialPanel?: PanelKey;
  initialStage?: StageKey;
  initialView?: ViewKey;
  initialRound?: number | null;
};

export async function TeamTournamentPage({
  slug,
  initialPanel = "tournament",
  initialStage = "qualifications",
  initialView = "matches",
  initialRound = null,
}: TeamTournamentPageProps) {
  const summary = await resolveTeamTournamentBySlug(slug);
  if (!summary) notFound();

  const detail = await fetchTeamTournamentDetail(summary.documentId);
  const eventSummary = await resolveTournamentEventSummary(slug);
  const canonicalSlug = buildTeamTournamentSlug(summary);
  const isCanonical = slug === canonicalSlug;

  return (
    <>
      <TeamTournamentDetailClient
        detail={detail}
        title={summary.title}
        eventSummary={eventSummary}
        canonicalSlug={canonicalSlug}
        slugIsCanonical={isCanonical}
        basePath={`/tournaments/team/${canonicalSlug}`}
        initialPanel={initialPanel}
        initialStage={initialStage}
        initialView={initialView}
        initialRound={initialRound}
      />
      {/* Σημείωση μεθοδολογίας: κάτω από τα αποτελέσματα, πάνω από το SEO block. */}
      <div className="px-4 pb-2">
        <div className="mx-auto max-w-6xl">
          <DataMethodologyNote
            source={federationWebsiteCredit(detail?.summary?.federation ?? summary.federation)}
            locale={detail?.summary?.labelLocale ?? summary.labelLocale}
          />
        </div>
      </div>
      {/* Server-rendered ομάδες/ρόστερ: το tabbed UI δεν έβγαζε αθλητές στο HTML. */}
      {detail ? <TeamTournamentSeoSection detail={detail} /> : null}
    </>
  );
}