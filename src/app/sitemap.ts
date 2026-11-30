import type { MetadataRoute } from "next";
import { getClubs, getFederations } from "@/lib/directory";
import { listNewsArticles } from "@/lib/cms/news";
import { buildTeamTournamentSlug, fetchTeamTournaments } from "@/lib/teamTournaments";
import { listPlayers, listTournamentEvents } from "@/lib/publicSiteData";
import { fetchRankingSeriesIndex } from "@/lib/rankings";
import { cebEditionHref } from "@/lib/cebRanking";
import { readCebRankingArchive, readCebRankingIndex } from "@/lib/cebRankingData";
import { fetchPublishedTournamentDocumentIds } from "@/lib/publicTournamentIndex";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://billiardtoday.com";

export const dynamic = "force-dynamic";

const staticRoutes = [
  "/",
  "/tournaments",
  "/players",
  "/clubs",
  "/federations",
  "/rankings",
  "/rankings/ceb",
  "/rankings/btr",
  "/stats/player-rankings",
  "/stats/tournament-comparison",
  "/handicap",
  "/contact",
  "/news",
  "/news/tournaments",
  "/live",
  "/manual",
  "/privacy-policy",
  "/terms-of-service",
  "/cookie-policy",
] as const;

const toAbsoluteUrl = (path: string) =>
  `${siteUrl.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;

/**
 * ΜΟΝΟ πραγματικές ημερομηνίες τροποποίησης.
 * Πριν, ΚΑΘΕ εγγραφή έπαιρνε `lastModified: new Date()` (η ώρα της κλήσης): το Google
 * το διαβάζει ως ψευδές σήμα και αγνοεί το lastmod σε ολόκληρο το sitemap. Όπου δεν
 * υπάρχει πραγματική ημερομηνία, το πεδίο μένει κενό — δεν βάζουμε σημερινή.
 */
const toLastModified = (value?: string | null): Date | undefined => {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

/**
 * Πότε άλλαξε το ΠΡΟΤΥΠΟ της σελίδας, όχι το record.
 *
 * Όταν προσθέτουμε ουσιαστικό περιεχόμενο σε ένα template (π.χ. βιογραφικό + 200
 * αγώνες στις σελίδες αθλητών), η σελίδα άλλαξε πραγματικά — αλλά το `updatedAt`
 * του record μένει στο παλιό. Η Google διαβάζει το lastmod, βλέπει «δεν άλλαξε από
 * τον Οκτώβριο» και δεν ξανασαρώνει: οι σελίδες μένουν κολλημένες σε παλιά
 * ετυμηγορία («Alternate page with proper canonical tag», ανιχνευμένες 5 μήνες πριν).
 *
 * Ανεβάζουμε την ημερομηνία ΜΟΝΟ όταν αλλάζει το πρότυπο — ποτέ αυθαίρετα σήμερα.
 */
const TEMPLATE_REVISION_PLAYERS = new Date("2026-11-16T00:00:00Z");
const TEMPLATE_REVISION_CLUBS = new Date("2026-11-16T00:00:00Z");
const TEMPLATE_REVISION_FEDERATIONS = new Date("2026-11-10T00:00:00Z");

const withTemplateRevision = (
  value: string | null | undefined,
  revision: Date,
): Date => {
  const record = toLastModified(value);
  return record && record > revision ? record : revision;
};

type SitemapEntryOptions = Pick<
  MetadataRoute.Sitemap[number],
  "changeFrequency" | "priority"
> & { lastModified?: Date };

const sitemapEntry = (
  path: string,
  options: SitemapEntryOptions = {},
): MetadataRoute.Sitemap[number] => {
  const entry: MetadataRoute.Sitemap[number] = {
    url: toAbsoluteUrl(path),
  };
  if (options.lastModified) entry.lastModified = options.lastModified;
  if (options.changeFrequency) entry.changeFrequency = options.changeFrequency;
  if (typeof options.priority === "number") entry.priority = options.priority;
  return entry;
};

/**
 * Οι σελίδες CEB: τα ζωντανά rankings και τα αρχειοθετημένα αντίγραφα κάθε έκδοσης.
 * Το αντίγραφο της *τρέχουσας* έκδοσης μένει έξω — είναι noindex (ίδιο περιεχόμενο με τη ζωντανή σελίδα).
 * Το lastmod είναι η ημερομηνία της ίδιας της έκδοσης (πραγματική), όχι η ώρα της κλήσης.
 */
const cebRankingEntries = (): MetadataRoute.Sitemap => {
  const available = readCebRankingIndex()?.available ?? [];
  const entries: MetadataRoute.Sitemap = [];

  for (const item of available) {
    entries.push(
      sitemapEntry(item.href, {
        changeFrequency: "weekly",
        priority: 0.7,
        lastModified: toLastModified(item.updatedAt),
      }),
    );

    for (const edition of readCebRankingArchive(item.slug)?.editions ?? []) {
      if (edition.edition === item.edition) continue;
      entries.push(
        sitemapEntry(cebEditionHref(item.slug, edition.key), {
          changeFrequency: "monthly",
          priority: 0.5,
          lastModified: toLastModified(edition.updatedAt),
        }),
      );
    }
  }

  return entries;
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [clubs, federations, players, tournamentEvents, rankingSeries, newsArticles, teamTournaments, publishedTournamentIds] =
    await Promise.all([
      getClubs().catch(() => []),
      getFederations().catch(() => []),
      // `withMatchCount`: το sitemap δημοσιεύει αθλητές ΜΟΝΟ με αγώνες (βλ. φίλτρο πιο κάτω).
      listPlayers(50000, { withMatchCount: true }).catch(() => []),
      listTournamentEvents(1000).catch(() => []),
      fetchRankingSeriesIndex().catch(() => []),
      listNewsArticles(500).catch(() => []),
      fetchTeamTournaments().catch(() => []),
      // `null` = το self-fetch απέτυχε → δεν φιλτράρουμε (ίδια συμπεριφορά με πριν).
      fetchPublishedTournamentDocumentIds().catch(() => null),
    ]);

  /**
   * Μόνο τα events που έχουν ΠΡΑΓΜΑΤΙΚΑ δημόσια σελίδα. Το `bt_events` περιέχει και
   * club-runtime/δοκιμαστικά events των οποίων η σελίδα δίνει 404 — το sitemap τα
   * δημοσίευε (3 επιβεβαιωμένα 404 στα 1.885 URLs, 02/11/2026).
   */
  const publicEvents = publishedTournamentIds
    ? tournamentEvents.filter((event) => publishedTournamentIds.has(event.documentId))
    : tournamentEvents;

  /**
   * Διπλές εγγραφές για την ΙΔΙΑ διοργάνωση (μετρημένο 02/11/2026, 403 σελίδες):
   *
   * - `/tournaments/european-championship-biathlon-national-teams-u21-2026` ΚΑΙ
   *   `/tournaments/team/…-2026` — δύο URLs, δύο self-canonical, και τα δύο στο sitemap.
   * - `/tournaments/diasyllogiko-v-katigoria-2025-2026-2024` — παλιό slug που κάνει 308
   *   στο `/tournaments/team/…-2025`, το οποίο είναι επίσης μέσα.
   *
   * Κανόνας = ΑΚΡΙΒΩΣ αυτός που εφαρμόζει η σελίδα (`src/app/tournaments/[slug]/page.tsx`):
   * event με `teamTournamentDocumentId` δίνει 308 στη σελίδα του ομαδικού — εκτός από τα
   * biathlon, που μένουν σκόπιμα στο κλασικό module (η σελίδα ΔΕΝ ανακατευθύνεται). Άρα:
   * τα μεν φεύγουν από το sitemap (το ομαδικό URL είναι ήδη εκεί), για τα δε φεύγει το
   * URL του ομαδικού (το ατομικό είναι το σωστό).
   *
   * Ένα sitemap με redirect-ενδιάμεσους και διπλά URLs καίει crawl budget χωρίς λόγο.
   */
  const isBiathlonEvent = (event: { title: string; gameType: string | null }) =>
    /biathlon/i.test(event.gameType ?? "") || /biathlon/i.test(event.title);

  const eventsRedirectingToTeam = new Set(
    publicEvents
      .filter((event) => event.teamTournamentDocumentId && !isBiathlonEvent(event))
      .map((event) => event.documentId),
  );
  const teamDocIdsCoveredByBiathlonEvent = new Set(
    publicEvents
      .filter((event) => event.teamTournamentDocumentId && isBiathlonEvent(event))
      .map((event) => event.teamTournamentDocumentId as string),
  );

  const entries = [
    // Σταθερές σελίδες: δεν έχουν πραγματικό updatedAt → χωρίς lastmod (ποτέ σημερινή ημερομηνία).
    ...staticRoutes.map((path) =>
      sitemapEntry(path, {
        changeFrequency: path === "/" ? "daily" : "weekly",
        priority: path === "/" ? 1 : 0.8,
      }),
    ),
    ...cebRankingEntries(),
    ...clubs.map((club) =>
      sitemapEntry(`/clubs/${club.slug}`, {
        changeFrequency: "weekly",
        priority: 0.7,
        lastModified: withTemplateRevision(club.updatedAt, TEMPLATE_REVISION_CLUBS),
      }),
    ),
    ...federations.map((federation) =>
      sitemapEntry(`/federations/${federation.slug}`, {
        changeFrequency: "weekly",
        priority: 0.7,
        lastModified: withTemplateRevision(
          federation.updatedAt,
          TEMPLATE_REVISION_FEDERATIONS,
        ),
      }),
    ),
    // Αθλητές στο ΚΥΡΙΟ sitemap: μόνο όσοι έχουν ουσιαστικό περιεχόμενο (≥5 αγώνες).
    // Οι υπόλοιποι ~1.400 (1-4 αγώνες, σελίδες 150-350 λέξεων) δηλώνονται στο
    // /sitemap-players.xml — δεν χάνονται, απλώς δεν αραιώνουν το κύριο αρχείο.
    // Μετρημένο 18/11/2026: 19 από 40 τυχαίες σελίδες αθλητών είχαν <400 λέξεις.
    ...players
      .filter((player) => {
        const count = player.matchCount;
        // Αν το `matchCount` λείπει (αποτυχία του query), ΔΕΝ φιλτράρουμε.
        if (count === undefined || count === null) return true;
        return count >= 5;
      })
      .map((player) =>
        sitemapEntry(player.href, {
          changeFrequency: "monthly",
          priority: 0.6,
          lastModified: withTemplateRevision(player.updatedAt, TEMPLATE_REVISION_PLAYERS),
        }),
      ),
    ...publicEvents
      .filter((event) => event.href && !eventsRedirectingToTeam.has(event.documentId))
      .flatMap((event) => {
        const href = event.href as string;
        // Οι καρτέλες έχουν δικό τους URL (βλ. `src/app/tournaments/[slug]/*`).
        // Το `/gallery` μπαίνει πάντα: η σελίδα δείχνει καθαρά «δεν υπάρχουν
        // φωτογραφίες ακόμη» και γεμίζει μόνη της μόλις ανέβει υλικό.
        const tabs = ["/timetable", "/standings", "/participants", "/gallery", "/info"];
        return [
          sitemapEntry(href, {
            changeFrequency: event.endDate ? "monthly" : "daily",
            priority: event.endDate ? 0.6 : 0.8,
            lastModified: toLastModified(event.updatedAt),
          }),
          ...tabs.map((tab) =>
            sitemapEntry(`${href}${tab}`, {
              changeFrequency: event.endDate ? "monthly" : "daily",
              priority: 0.5,
              lastModified: toLastModified(event.updatedAt),
            }),
          ),
        ];
      }),
    ...rankingSeries.map((series) =>
      sitemapEntry(`/rankings/${series.slug}`, {
        changeFrequency: "weekly",
        priority: 0.7,
      }),
    ),
    // Οι σελίδες ομαδικών διοργανώσεων έλειπαν τελείως από το sitemap.
    // Όπου το ίδιο event έχει και ατομική σελίδα με πλήρες περιεχόμενο (biathlon), μένει
    // μόνο εκείνη — αλλιώς δύο URLs για μία διοργάνωση.
    ...teamTournaments
      .filter((teamTournament) => !teamDocIdsCoveredByBiathlonEvent.has(teamTournament.documentId))
      .flatMap((teamTournament) => {
        const slug = buildTeamTournamentSlug(teamTournament);
        // Οι καρτέλες της διοργάνωσης είναι ξεχωριστές σελίδες με δικό τους περιεχόμενο
        // (τελική κατάταξη, ομάδες/ρόστερ, στατιστικά, πρόγραμμα, πληροφορίες).
        // Οι αγωνιστικές (/round/N) δεν μπαίνουν εδώ — ανακαλύπτονται από τους συνδέσμους
        // της σελίδας, ώστε το sitemap να μη χρειάζεται ένα API call ανά διοργάνωση.
        const tabs = ["", "/standings", "/teams", "/statistics", "/timetable", "/info"];
        return tabs.map((tab) =>
          sitemapEntry(`/tournaments/team/${slug}${tab}`, {
            changeFrequency: "weekly",
            priority: tab === "" ? 0.6 : 0.5,
          }),
        );
      }),
    ...newsArticles.map((article) =>
      sitemapEntry(`/news/${article.slug}`, {
        changeFrequency: "monthly",
        priority: 0.7,
        lastModified: toLastModified(article.updatedAt || article.publishedAt),
      }),
    ),
  ];

  return Array.from(
    new Map(entries.map((entry) => [entry.url, entry])).values(),
  );
}
