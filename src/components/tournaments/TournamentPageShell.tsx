import { notFound, permanentRedirect } from "next/navigation";

import { TournamentDetailPage } from "@/components/tournaments/TournamentDetailPage";
import { TournamentSeoSection } from "@/components/public/TournamentSeoSection";
import { TournamentResultsSection } from "@/components/public/TournamentResultsSection";
import { TournamentStageAverageChart } from "@/components/public/TournamentStageAverageChart";
import { TournamentNewsSection } from "@/components/public/TournamentNewsSection";
import { CmsPageShell } from "@/components/cms/CmsPageShell";
import { findNewsArticlesForTournament } from "@/lib/cms/news";
import { getCmsAppearance, getCmsSiteSettings } from "@/lib/cms/strapi";
import { getRankingSeriesData } from "@/lib/rankings";
import {
  getTournamentSeoData,
  getTournamentSeoStages,
  getTournamentStageTotals,
  type TournamentSeoStage,
  type TournamentStageTotal,
} from "@/lib/tournamentSeoServer";
import {
  buildTeamTournamentSlug,
  fetchTeamTournamentByDocumentId,
} from "@/lib/teamTournaments";
import { buildTournamentSlug, resolveTournamentEventSummary } from "@/lib/tournaments";
import { buildTournamentStructuredData } from "@/lib/tournamentStructuredData";
import { detectLanguage } from "@/lib/pageLanguage";
import { PageLanguageProvider } from "@/contexts/PageLanguageContext";
import { HtmlLangSync } from "@/components/HtmlLangSync";

/**
 * Το σώμα της σελίδας ατομικού τουρνουά — ένα σημείο για την κύρια σελίδα και τις
 * καρτέλες που έχουν δικό τους URL (`/timetable` κ.λπ.).
 *
 * ΓΙΑΤΙ ΞΕΧΩΡΙΣΤΟ ΑΡΧΕΙΟ: η λογική (redirect ομαδικών, canonical slug, SEO σύνολα,
 * άρθρα) είναι ίδια παντού. Αντίγραφο ανά διαδρομή θα απέκλινε με την πρώτη διόρθωση.
 */
export type TournamentPageShellProps = {
  slug: string;
  searchParams?: Record<string, string | string[] | undefined>;
  initialPanel?:
    | "stages"
    | "finals"
    | "gallery"
    | "timetable"
    | "participants"
    | "info"
    | "news";
};

export async function TournamentPageShell({
  slug,
  searchParams = {},
  initialPanel = "stages",
}: TournamentPageShellProps) {
  const resolvedSearchParams = searchParams;
  /**
   * Η διόρθωση του slug (παλιό → canonical) ΔΕΝ πρέπει να πετάει το query string:
   * ένα link από email (?panel=finals|timetable) αλλιώς χάνει την καρτέλα του στη
   * μέση της διαδρομής και προσγειώνει στην πρώτη καρτέλα.
   */
  const queryString = new URLSearchParams(
    Object.entries(resolvedSearchParams).flatMap(([key, value]) =>
      value == null
        ? []
        : Array.isArray(value)
          ? value.map((item) => [key, item] as [string, string])
          : [[key, value] as [string, string]],
    ),
  ).toString();
  const withQuery = (path: string) => (queryString ? `${path}?${queryString}` : path);
  const [summary, settings, appearance] = await Promise.all([
    resolveTournamentEventSummary(slug),
    getCmsSiteSettings(),
    getCmsAppearance(),
  ]);

  if (!summary) {
    notFound();
  }

  // Team tournaments (e.g. CEB National Teams) render on their own detail
  // page with groups/standings/matches — redirect the generic event route
  // there so federation/club lists point to the right page.
  // Biathlon is exempt: it lives in the classic event module (bt-groups +
  // BiathlonTables in TournamentEventsContent) so it must keep the standard
  // tournament look like every other CEB event.
  const biathlonDetected =
    /biathlon/i.test(summary.gameType ?? "") ||
    /biathlon/i.test(summary.rulesetKey ?? "");
  if (summary.teamTournamentDocumentId && !biathlonDetected) {
    const teamSummary = await fetchTeamTournamentByDocumentId(
      summary.teamTournamentDocumentId,
    );
    if (teamSummary) {
      permanentRedirect(withQuery(`/tournaments/team/${buildTeamTournamentSlug(teamSummary)}`));
    }
  }

  const canonicalSlug = buildTournamentSlug(
    summary.source === "club_tournament"
      ? summary.canonicalId || summary.tournamentSlug || summary.documentId
      : "",
    summary.title,
    summary.season,
  );
  if (slug !== canonicalSlug) {
    permanentRedirect(withQuery(`/tournaments/${canonicalSlug}`));
  }

  const initialSeriesData = summary.rankingSeriesSlug
    ? await getRankingSeriesData(summary.rankingSeriesSlug)
    : null;

  // Server-rendered περιεχόμενο διοργάνωσης (συμμετέχοντες + τελική κατάταξη): η
  // σελίδα έβγαινε με ~1.600 χαρακτήρες κειμένου και κανένα link προς αθλητές.
  // Παράλληλα (Promise.all) τα αποτελέσματα ανά φάση: οι καρτέλες MATCHES/RANKING
  // ζωγραφίζονται με κλικ, άρα στο HTML δεν υπήρχε κανένας αγώνας. Ξεχωριστό query,
  // ώστε αποτυχία του ενός να μη ρίχνει το άλλο.
  const [seoData, seoStages, stageTotals, relatedNews] = await Promise.all([
    getTournamentSeoData(summary.documentId),
    getTournamentSeoStages(summary.documentId).catch(() => [] as TournamentSeoStage[]),
    // Σύνολα ανά φάση για το γράφημα μέσου όρου: ξεχωριστό, ελαφρύ query (μόνο
    // points/innings) ώστε το σύνολο να είναι πλήρες και όχι κομμένο στις 200
    // γραμμές των πινάκων αγώνων.
    getTournamentStageTotals(summary.documentId).catch(() => [] as TournamentStageTotal[]),
    // Άρθρα που ανήκουν σε αυτή τη διοργάνωση: πρώτα η σχέση `page.tournament` (ό,τι
    // διαλέγει ο χειριστής στο admin), μετά τα παλιά άρθρα που απλώς αναφέρουν το
    // `/tournaments/<slug>` στο κείμενό τους — ένωση, ώστε κανένα να μη χαθεί.
    findNewsArticlesForTournament({
      tournamentSlug: summary.tournamentSlug,
      publicSlug: canonicalSlug,
    }).catch(() => []),
  ]);

  /**
   * Γλώσσα σελίδας από το ΟΡΑΤΟ κείμενο του τουρνουά (τίτλος, περιγραφή, τόπος).
   * Τα ελληνικά club tournaments της ΕΟΑΑ έχουν ελληνικούς τίτλους και περιγραφή,
   * άρα δηλώνονται `el` — πριν δήλωναν `en` σε όλο το site.
   */
  const language = detectLanguage(
    summary.title,
    summary.description,
    summary.venueName,
    summary.venueCity,
  );

  return (
    <CmsPageShell settings={settings} appearance={appearance}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(buildTournamentStructuredData(summary)),
        }}
      />
      <PageLanguageProvider language={language}>
      <HtmlLangSync />
      <TournamentDetailPage
        summary={summary}
        initialEventData={null}
        initialSeriesData={initialSeriesData}
        preferredStageDocumentId={
          typeof resolvedSearchParams.stage === "string"
            ? resolvedSearchParams.stage
            : null
        }
        preferredGroupParam={
          typeof resolvedSearchParams.group === "string"
            ? resolvedSearchParams.group
            : null
        }
        preferredMatchParam={
          typeof resolvedSearchParams.match === "string"
            ? resolvedSearchParams.match
            : null
        }
        relatedNewsCount={relatedNews.length}
        initialPanel={initialPanel}
        panelBasePath={`/tournaments/${canonicalSlug}`}
        stageChart={
          <TournamentStageAverageChart stages={stageTotals} title={summary.title} />
        }
        seoSection={
          <>
            {seoData ? <TournamentSeoSection data={seoData} /> : null}
            <TournamentResultsSection stages={seoStages} title={summary.title} />
          </>
        }
        newsSection={<TournamentNewsSection articles={relatedNews} />}
      />
      </PageLanguageProvider>
    </CmsPageShell>
  );
}