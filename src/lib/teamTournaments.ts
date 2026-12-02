/**
 * Team tournaments (διασυλλογικά) — public frontend data layer.
 *
 * Fetches from Strapi public REST API (read permissions granted for
 * team-tournament / team-match / team-match-set / team / team-group).
 * Standings computation mirrors the admin matches page exactly:
 *   src/app/(protected-pages)/admin/team-tournaments/[id]/matches/page.tsx
 * and the Strapi lifecycle src/api/team-match-set/content-types/team-match-set/lifecycles.js
 */

import {
  nameVariantForFederationLevel,
  type NameVariant,
  type PlayerNamePair,
} from "@/lib/playerNameVariant";
import type { LabelLocale } from "@/lib/teamTournamentLabels";
import { getCountryCode } from "@/lib/countryFlags";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type TeamTournamentFederation = {
  documentId: string | null;
  name: string | null;
  slug: string | null;
  /** Αρχική σελίδα της ομοσπονδίας (`/federations/<slug|documentId>`) για το λογότυπο του hero. */
  href: string | null;
  logoUrl: string | null;
  level: string | null;
  /** Χώρα της ομοσπονδίας (`Greece`, `Netherlands`…) — κρίνει και τη γλώσσα των ετικετών. */
  country: string | null;
  /** Επίσημος ιστότοπος της ομοσπονδίας — η ένδειξη «Source …» κάτω από τα αποτελέσματα. */
  website: string | null;
};

export type TeamTournamentSummary = {
  documentId: string;
  title: string;
  teamSize: number | null;
  divisionName: string | null;
  formatType: string | null;
  countryCode: string | null;
  season: number | null;
  gameType: string | null;
  config: Record<string, unknown> | null;
  scoringConfig: Record<string, unknown> | null;
  teamCount: number;
  /**
   * Πόσες ΟΜΑΔΕΣ περνούν από κάθε όμιλο στην τελική φάση (`config.qualifyPerGroup`, από την
   * εφαρμογή της ομοσπονδίας). `null` = δεν το ξέρουμε → μένει η παλιά προεπιλογή (4).
   */
  qualifyPerGroup: number | null;
  /** `federation.level` (national / confederation / world) — κρίνει ποιο όνομα αθλητή δείχνουμε. */
  federationLevel: string | null;
  /**
   * Η διοργανώτρια ομοσπονδία (όνομα + slug + λογότυπο) — τροφοδοτεί το λογότυπο και
   * τον σύνδεσμο του hero στα ομαδικά, που δεν έχουν event summary (π.χ. ΕΟΑΑ).
   */
  federation: TeamTournamentFederation | null;
  /** national → εθνικό όνομα· διεθνείς διοργανώσεις → International Name. */
  nameVariant: NameVariant;
  /**
   * Γλώσσα των ετικετών της σελίδας: `config.labelLocale` αν υπάρχει, αλλιώς από τη χώρα
   * της ομοσπονδίας (GR → `el`, οποιαδήποτε άλλη → `en`).
   */
  labelLocale: LabelLocale;
};

/** Κριτήριο ισοβαθμίας κατάταξης ομίλου (`config.tiebreak` της διοργάνωσης). */
export type TiebreakMode = "diff" | "points";

export type TeamEntity = {
  id: number | null;
  documentId: string | null;
  name: string;
  slug: string | null;
  category: string | null;
};

export type TeamGroup = {
  id: number | null;
  documentId: string | null;
  groupKey: string;
  title: string | null;
  teams: TeamEntity[];
};

/** Ο αθλητής ενός αγώνα: ταυτότητα προφίλ + και τα δύο ονόματα. */
export type TeamSetPlayer = PlayerNamePair & {
  /** Αριθμητικό id — η σύμβαση του site για τους συνδέσμους προφίλ (`/players/1954-…`). */
  id: number | null;
  documentId: string | null;
  national: string | null;
  international: string | null;
};

export type TeamMatchSet = {
  id: number | null;
  documentId: string | null;
  boardIndex: number | null;
  result: string | null;
  homePoints: number | null;
  awayPoints: number | null;
  homeInnings: number | null;
  awayInnings: number | null;
  homeHighRun: number | null;
  awayHighRun: number | null;
  /** Μέγεθος τραπεζιού όπως το δίνει η πηγή («3m10», «2m80», «2m80GC»). */
  tableSize: string | null;
  homePlayer: TeamSetPlayer | null;
  awayPlayer: TeamSetPlayer | null;
};

export type MatchComputed = {
  homeTotalPoints: number;
  awayTotalPoints: number;
  homeTotalInnings: number;
  awayTotalInnings: number;
  homeHighRun: number;
  awayHighRun: number;
  homeBoardPoints: number;
  awayBoardPoints: number;
  homeCaromPoints: number;
  awayCaromPoints: number;
  homeTeamPoints: number;
  awayTeamPoints: number;
  boardCount: number;
};
export type NormalizedTeamMatch = {
  id: number | null;
  documentId: string | null;
  stage: string;
  groupKey: string;
  round: number | null;
  status: string;
  matchDate: string | null;
  homeTeamName: string;
  awayTeamName: string;
  homeTeamId: number | null;
  awayTeamId: number | null;
  winnerTeamName: string | null;
  sets: TeamMatchSet[];
  computed: MatchComputed;
};

export type ComputedStandingRow = {
  key: string;
  teamId: number | null;
  teamName: string;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  leaguePoints: number;
  framesFor: number;
  framesAgainst: number;
  frameDiff: number;
  pointsFor: number;
  /** Ίδιο με `pointsFor`, αλλά με τους πόντους των 2,80 m επί 0,86 — τροφοδοτεί το `avg`. */
  pointsForWeighted: number;
  pointsAgainst: number;
  inningsFor: number;
  caromPointsFor: number;
  caromPointsAgainst: number;
  avg: number;
  highestRun: number;
};

export type TeamTournamentDetail = {
  summary: TeamTournamentSummary;
  groups: TeamGroup[];
  matches: NormalizedTeamMatch[];
  standingsByGroup: Record<string, ComputedStandingRow[]>;
  /**
   * Γενική κατάταξη **πριν** τα play-off: ίδια βαθμολογία, αλλά χωρίς τους αγώνες κόντρα στις
   * ομάδες που δεν προκρίθηκαν (η τελευταία ομάδα κάθε ομίλου 8 ομάδων υποβιβάζεται και οι
   * αγώνες της δεν μετράνε στην κατάταξη που στέλνει η Ομοσπονδία). `null` = δεν ορίζεται
   * (`config.qualificationPlayed` λείπει) → η σελίδα δείχνει την κανονική κατάταξη.
   */
  qualificationStandings: Record<string, ComputedStandingRow[]> | null;
  /** Ρόστερ ανά ομάδα (κλειδί: documentId ομάδας) — «ποιοι αθλητές συμμετέχουν». */
  rosters: TeamRosters;
};

// ---------------------------------------------------------------------------
// Fetch helpers (public REST, no auth needed)
// ---------------------------------------------------------------------------

const IS_PRODUCTION = process.env.NODE_ENV === "production";
const PRIMARY_STRAPI_URL =
  process.env.STRAPI_API_URL ||
  (IS_PRODUCTION ? "http://127.0.0.1:1337" : process.env.NEXT_PUBLIC_STRAPI_URL) ||
  "https://app.billiardtoday.com";
const FALLBACK_STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || (IS_PRODUCTION ? "https://app.billiardtoday.com" : undefined);
const STRAPI_URLS = Array.from(
  new Set([PRIMARY_STRAPI_URL, FALLBACK_STRAPI_URL].filter(Boolean)),
) as string[];

/**
 * Το token του server (ίδιο pattern με το federationPageData) — χρειάζεται για ό,τι δεν
 * επιτρέπει ο δημόσιος ρόλος, π.χ. το `federation.level` πάνω στο team-tournament.
 * Τρέχει μόνο server-side· αν λείπει, πέφτουμε στη δημόσια κλήση.
 */
const STRAPI_SERVER_TOKEN = (process.env.STRAPI_API_TOKEN ?? "").trim();

const fetchPublic = async (path: string, opts?: { auth?: boolean }): Promise<unknown> => {
  const runtimeOptions: RequestInit & { next?: { revalidate: number } } = IS_PRODUCTION
    ? { next: { revalidate: 60 } }
    : { cache: "no-store" };
  const headers =
    opts?.auth && STRAPI_SERVER_TOKEN
      ? { Authorization: `Bearer ${STRAPI_SERVER_TOKEN}` }
      : undefined;

  for (const baseUrl of STRAPI_URLS) {
    const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    const response = await fetch(url, headers ? { ...runtimeOptions, headers } : runtimeOptions).catch(() => null);
    if (response?.ok) {
      return response.json().catch(() => null);
    }
  }
  return null;
};

const readList = (json: unknown): Record<string, unknown>[] => {
  if (!json || typeof json !== "object") return [];
  const data = (json as { data?: unknown }).data;
  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
};

// ---------------------------------------------------------------------------
// Normalization helpers
// ---------------------------------------------------------------------------

const toNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const readString = (value: unknown): string | null => {
  const cleaned = String(value || "").trim();
  return cleaned || null;
};

/** Strapi v5 entities are flat (no `attributes` wrapper); handle both shapes. */
const flatten = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object") return {};
  const record = value as Record<string, unknown>;
  if (record.attributes && typeof record.attributes === "object") {
    return { ...(record.attributes as Record<string, unknown>), ...record };
  }
  return record;
};

const unwrapRelationArray = (value: unknown): Record<string, unknown>[] => {
  if (!value) return [];
  if (typeof value === "object" && "data" in (value as Record<string, unknown>)) {
    const data = (value as { data?: unknown }).data;
    return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  }
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
};

const GREEK_TO_LATIN: Record<string, string> = {
  α: "a",
  β: "v",
  γ: "g",
  δ: "d",
  ε: "e",
  ζ: "z",
  η: "i",
  θ: "th",
  ι: "i",
  κ: "k",
  λ: "l",
  μ: "m",
  ν: "n",
  ξ: "x",
  ο: "o",
  π: "p",
  ρ: "r",
  σ: "s",
  ς: "s",
  τ: "t",
  υ: "y",
  φ: "f",
  χ: "ch",
  ψ: "ps",
  ω: "o",
};

const transliterateGreek = (value: string): string =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split("")
    .map((char) => {
      const lower = char.toLowerCase();
      return GREEK_TO_LATIN[lower] ?? char;
    })
    .join("");

export const slugifyTeamTournamentSlug = (value: string): string =>
  transliterateGreek(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

// ---------------------------------------------------------------------------
// Team tournament summary
// ---------------------------------------------------------------------------

/**
 * Γλώσσα ονομάτων αθλητών για τη διοργάνωση.
 *
 * `config.nameVariant` (`"international"` | `"national"`) υπεργράφει τον κανόνα του
 * federation level — χρειάζεται όταν μια εθνική ομοσπονδία διοργανώνει πρωτάθλημα που
 * δημοσιεύεται σε αγγλόφωνη σελίδα (π.χ. KNBB Kozoom League). Οι ελληνικές διοργανώσεις
 * δεν στέλνουν το πεδίο, άρα μένουν στον κανόνα `nameVariantForFederationLevel`.
 */
const resolveNameVariant = (
  config: Record<string, unknown>,
  federationLevel: string | null,
): NameVariant => {
  const override = readString(config.nameVariant)?.toLowerCase();
  if (override === "international" || override === "national") return override;
  return nameVariantForFederationLevel(federationLevel);
};

/**
 * Γλώσσα των ετικετών της σελίδας (ίδια λογική με το `nameVariant`).
 *
 * `config.labelLocale` (`"en"` | `"el"`, case-insensitive) υπεργράφει τον κανόνα — π.χ. μια
 * ελληνική ομοσπονδία που δημοσιεύει διεθνές πρωτάθλημα. Αλλιώς: χώρα GR → ελληνικά,
 * οποιαδήποτε άλλη → αγγλικά. Οι ελληνικές διοργανώσεις δεν στέλνουν το πεδίο, άρα μένουν
 * στην ίδια ελληνική σελίδα που έβγαζαν πάντα.
 *
 * Σειρά προτεραιότητας χώρας: πρώτα το `country_code` του ίδιου του team-tournament (η χώρα
 * της διοργάνωσης, default GR — είναι και το μόνο που φτάνει στη λίστα, όπου ο δημόσιος
 * ρόλος δεν βλέπει τη σχέση federation), και μετά η χώρα της ομοσπονδίας. Έτσι το
 * «European Championship …» της ΕΟΑΑ (country_code GR, federation CEB) μένει ελληνικό, ενώ
 * το ολλανδικό Kozoom League (NL) βγαίνει αγγλικό.
 */
export const resolveLabelLocale = (
  config: Record<string, unknown>,
  countryCode: string | null,
  federationCountry: string | null,
): LabelLocale => {
  const override = readString(config.labelLocale)?.toLowerCase();
  if (override === "en" || override === "el") return override;
  const code =
    readString(countryCode)?.toUpperCase() ?? getCountryCode(federationCountry) ?? null;
  return code === "GR" ? "el" : "en";
};

/**
 * Κριτήριο ισοβαθμίας της κατάταξης ομίλου — το ορίζει η διοργάνωση, όχι εμείς.
 *
 * `config.tiebreak` (`"diff"` | `"points"`, case-insensitive):
 * - `"diff"` (προεπιλογή, όταν λείπει) → βαθμοί → διαφορά πόντων → Μ.Ο. → σερί (DBU/FPB/ΕΟΑΑ).
 * - `"points"` → βαθμοί → σύνολο πόντων (PP / framesFor) → Μ.Ο. → σερί (KNBB Kozoom League).
 *
 * Μην αλλάξεις το default: η γερμανική και η πορτογαλική κατάταξη ταιριάζουν 100% με
 * το diff-first σχήμα.
 */
export const resolveTiebreakMode = (
  config: Record<string, unknown> | null | undefined,
): TiebreakMode =>
  String(readString(config?.tiebreak) ?? "").toLowerCase() === "points" ? "points" : "diff";

const normalizeTeamTournamentSummary = (raw: unknown): TeamTournamentSummary | null => {
  const entity = flatten(raw);
  const title = readString(entity.title);
  if (!title) return null;

  const config =
    entity.config && typeof entity.config === "object"
      ? (entity.config as Record<string, unknown>)
      : {};
  const scoringConfig =
    entity.scoring_config && typeof entity.scoring_config === "object"
      ? (entity.scoring_config as Record<string, unknown>)
      : null;

  const season = toNumber(config.season);
  const gameType = readString(config.game_type);
  // Το επίπεδο της ομοσπονδίας φτάνει από το populate του federation (level).
  const federation = flatten(entity.federation);
  const federationLevel = readString(federation.level) || null;
  const federationSlug = readString(federation.slug);
  const federationDocumentId = readString(federation.documentId);
  const federationLogo = flatten(federation.logo);
  const federationName = readString(federation.name);
  const federationCountry = readString(federation.country);
  const federationTarget = federationSlug ?? federationDocumentId;
  const countryCode = readString(entity.country_code);

  return {
    documentId: readString(entity.documentId) || "",
    title,
    teamSize: toNumber(entity.team_size),
    divisionName: readString(entity.division_name),
    formatType: readString(entity.format_type),
    countryCode,
    season,
    gameType,
    config,
    scoringConfig,
    teamCount: 0,
    qualifyPerGroup: toNumber(config.qualifyPerGroup) ?? null,
    federationLevel,
    federation:
      federationName || federationSlug || federationDocumentId || federationLogo.url
        ? {
            documentId: federationDocumentId,
            name: federationName,
            slug: federationSlug,
            href: federationTarget ? `/federations/${federationTarget}` : null,
            logoUrl: readString(federationLogo.url),
            level: federationLevel,
            country: federationCountry,
            website: readString(federation.website) || null,
          }
        : null,
    nameVariant: resolveNameVariant(config, federationLevel),
    labelLocale: resolveLabelLocale(config, countryCode, federationCountry),
  };
};

export const fetchTeamTournaments = async (): Promise<TeamTournamentSummary[]> => {
  const params = new URLSearchParams();
  params.append("populate[federation][fields][0]", "level");
  params.append("populate[federation][fields][1]", "name");
  params.append("populate[federation][fields][2]", "slug");
  params.append("populate[federation][fields][3]", "documentId");
  params.append("populate[federation][fields][4]", "country");
  params.append("populate[federation][fields][5]", "website");
  params.append("populate[federation][populate][logo][fields][0]", "url");
  params.set("pagination[pageSize]", "100");
  params.set("sort[0]", "title:asc");
  const json = await fetchPublic(`/api/team-tournaments?${params.toString()}`);
  const items = readList(json);

  const summaries = items
    .map(normalizeTeamTournamentSummary)
    .filter((s): s is TeamTournamentSummary => Boolean(s));

  // Team counts via groups relation (populate teams, count unique)
  const withCounts = await Promise.all(
    summaries.map(async (summary) => {
      const groupsParams = new URLSearchParams();
      groupsParams.set(
        "filters[team_tournament][documentId][$eq]",
        summary.documentId,
      );
      groupsParams.set("populate[teams][fields][0]", "name");
      groupsParams.set("pagination[pageSize]", "100");
      const groupsJson = await fetchPublic(`/api/team-groups?${groupsParams.toString()}`);
      const teamIds = new Set<number>();
      readList(groupsJson).forEach((g) => {
        unwrapRelationArray(flatten(g).teams).forEach((t) => {
          const id = toNumber(t.id);
          if (id !== null) teamIds.add(id);
        });
      });
      return { ...summary, teamCount: teamIds.size };
    }),
  );

  return withCounts;
};

export const buildTeamTournamentSlug = (summary: TeamTournamentSummary): string => {
  const base = slugifyTeamTournamentSlug(summary.title);
  return summary.season ? `${base}-${summary.season}` : base;
};

/** «…-u21-2026» και «…-u21-2025-2026» → «…-u21»: παλιά URLs δεν πρέπει να σβήνονται όταν
 * αλλάζει η μορφή της σεζόν (αριθμός → εύρος). */
const stripSeasonSuffix = (slug: string): string =>
  slug.replace(/-(19|20)\d{2}(?:-(19|20)\d{2})?$/, "");

export const resolveTeamTournamentBySlug = async (
  slug: string,
): Promise<TeamTournamentSummary | null> => {
  const cleanSlug = slugifyTeamTournamentSlug(String(slug || "").trim());
  if (!cleanSlug) return null;

  const all = await fetchTeamTournaments();
  const exact = all.find((s) => buildTeamTournamentSlug(s) === cleanSlug);
  if (exact) return exact;

  // Δεύτερη ευκαιρία χωρίς την κατάληξη σεζόν (η σελίδα κάνει 301 στο canonical).
  const target = stripSeasonSuffix(cleanSlug);
  return all.find((s) => stripSeasonSuffix(buildTeamTournamentSlug(s)) === target) ?? null;
};

/**
 * Το επίπεδο + όνομα/slug/λογότυπο της ομοσπονδίας (national/confederation/world) — κρίνει
 * ποιο όνομα αθλητή δείχνουμε ΚΑΙ τροφοδοτεί το λογότυπο/σύνδεσμο του hero.
 */
const FEDERATION_SUMMARY_PARAMS = [
  "populate[federation][fields][0]=level",
  "populate[federation][fields][1]=name",
  "populate[federation][fields][2]=slug",
  "populate[federation][fields][3]=documentId",
  "populate[federation][fields][4]=country",
  "populate[federation][fields][5]=website",
  "populate[federation][populate][logo][fields][0]=url",
].join("&");

export const fetchTeamTournamentByDocumentId = async (
  documentId: string,
): Promise<TeamTournamentSummary | null> => {
  if (!documentId) return null;
  const path = `/api/team-tournaments/${documentId}?${FEDERATION_SUMMARY_PARAMS}`;
  // Ο δημόσιος ρόλος δεν βλέπει τη σχέση federation (γυρίζει null) — με το token του
  // server έρχεται το επίπεδο, που κρίνει αν δείχνουμε εθνικά ή διεθνή ονόματα αθλητών.
  const json = (await fetchPublic(path, { auth: true })) ?? (await fetchPublic(path));
  if (!json) return null;
  // Single-entity responses are wrapped in { data: {...} } — unwrap before normalize.
  const data = (json as { data?: unknown }).data ?? json;
  return normalizeTeamTournamentSummary(data);
};

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------

const normalizeTeamGroup = (raw: unknown): TeamGroup | null => {
  const entity = flatten(raw);
  const groupKey = readString(entity.group_key);
  if (!groupKey) return null;

  const teams = unwrapRelationArray(entity.teams)
    .map((t) => {
      const team = flatten(t);
      const name = readString(team.name);
      if (!name) return null;
      return {
        id: toNumber(team.id),
        documentId: readString(team.documentId),
        name,
        slug: readString(team.slug),
        category: readString(team.category),
      } satisfies TeamEntity;
    })
    .filter((t): t is TeamEntity => Boolean(t));

  return {
    id: toNumber(entity.id),
    documentId: readString(entity.documentId),
    groupKey,
    title: readString(entity.title),
    teams,
  };
};

export const fetchTeamGroups = async (
  tournamentDocumentId: string,
): Promise<TeamGroup[]> => {
  if (!tournamentDocumentId) return [];
  const params = new URLSearchParams();
  params.set("filters[team_tournament][documentId][$eq]", tournamentDocumentId);
  params.set("populate[teams][fields][0]", "name");
  params.set("populate[teams][fields][1]", "slug");
  params.set("populate[teams][fields][2]", "category");
  params.set("pagination[pageSize]", "100");
  params.set("sort[0]", "group_key:asc");
  const json = await fetchPublic(`/api/team-groups?${params.toString()}`);
  return readList(json)
    .map(normalizeTeamGroup)
    .filter((g): g is TeamGroup => Boolean(g));
};

// ---------------------------------------------------------------------------
// Matches + sets
// ---------------------------------------------------------------------------

const normalizeTeamSetPlayer = (raw: unknown): TeamSetPlayer | null => {
  const player = flatten(raw);
  const id = toNumber(player.id);
  const documentId = readString(player.documentId) || null;
  const national = readString(player.full_name) || null;
  const international = readString(player.full_name_en) || null;
  if (!id && !documentId && !national && !international) return null;
  return { id, documentId, national, international };
};

// ---------------------------------------------------------------------------
// Ρόστερ ομάδας (team-member) — «ποιοι αθλητές συμμετέχουν στην ομάδα»
// ---------------------------------------------------------------------------

/**
 * Ο αθλητής του ρόστερ μιας ομάδας. Πηγή: `team-member` του BT (team + player + season) —
 * ΟΧΙ τα boards των αγώνων, γι' αυτό φαίνεται και αθλητής που δεν έχει παίξει ακόμη.
 */
export type TeamRosterMember = TeamSetPlayer & {
  /** captain · player · substitute (τιμές του BT). */
  role: string | null;
  isCaptain: boolean;
  season: string | null;
};

/** Ρόστερ ανά ομάδα — κλειδί το `documentId` της ομάδας. */
export type TeamRosters = Record<string, TeamRosterMember[]>;

/** Όταν δεν υπάρχει ρόστερ για την περίοδο της διοργάνωσης, δείχνουμε ό,τι υπάρχει. */
const preferSeason = (rows: TeamRosterMember[], seasonLabel: string | null): TeamRosterMember[] => {
  if (!seasonLabel) return rows;
  const inSeason = rows.filter((row) => row.season === seasonLabel);
  return inSeason.length ? inSeason : rows;
};

const dedupeMembers = (rows: TeamRosterMember[]): TeamRosterMember[] => {
  const seen = new Map<string, TeamRosterMember>();
  for (const row of rows) {
    const key = row.documentId
      ? `d:${row.documentId}`
      : `${row.national ?? ""}|${row.international ?? ""}`;
    const existing = seen.get(key);
    // Σε διπλή εγγραφή κερδίζει ο αρχηγός.
    if (!existing || (row.isCaptain && !existing.isCaptain)) seen.set(key, row);
  }
  return Array.from(seen.values());
};

/**
 * Ρόστερ των ομάδων ενός ομαδικού τουρνουά. Το `team-member` ΔΕΝ είναι στον δημόσιο ρόλο,
 * γι' αυτό η κλήση γίνεται με το token του server (fallback στη δημόσια αν λείπει).
 */
const fetchTeamRosters = async (
  teamDocumentIds: string[],
  seasonLabel: string | null,
): Promise<TeamRosters> => {
  const ids = Array.from(
    new Set(teamDocumentIds.map((value) => String(value || "").trim()).filter(Boolean)),
  );
  if (!ids.length) return {};

  const params = new URLSearchParams();
  // Επιλεγμένα πεδία (ΟΧΙ `populate=*`): το πλήρες populate του bt-player σκάει στο
  // `photo_main` (πεδίο στο schema, όχι στη βάση) → ValidationError 400.
  params.set("populate[player][fields][0]", "full_name");
  params.set("populate[player][fields][1]", "full_name_en");
  params.set("populate[team][fields][0]", "name");
  params.set("pagination[pageSize]", "500");
  ids.forEach((id, index) => params.set(`filters[team][documentId][$in][${index}]`, id));

  const json = await fetchPublic(`/api/team-members?${params.toString()}`, { auth: true });

  const byTeam = new Map<string, TeamRosterMember[]>();
  for (const raw of readList(json)) {
    const row = flatten(raw);
    const teamDocumentId = readString(flatten(row.team).documentId);
    const player = normalizeTeamSetPlayer(row.player);
    if (!teamDocumentId || !player) continue;
    const member: TeamRosterMember = {
      ...player,
      role: readString(row.role),
      isCaptain: row.is_captain === true,
      season: readString(row.season),
    };
    byTeam.set(teamDocumentId, [...(byTeam.get(teamDocumentId) ?? []), member]);
  }

  const rosters: TeamRosters = {};
  for (const [teamDocumentId, rows] of byTeam) {
    rosters[teamDocumentId] = dedupeMembers(preferSeason(rows, seasonLabel));
  }
  return rosters;
};

const normalizeTeamMatchSet = (raw: unknown): TeamMatchSet | null => {
  const entity = flatten(raw);
  const homePlayer = normalizeTeamSetPlayer(entity.home_player);
  const awayPlayer = normalizeTeamSetPlayer(entity.away_player);

  return {
    id: toNumber(entity.id),
    documentId: readString(entity.documentId),
    boardIndex: toNumber(entity.board_index),
    result: readString(entity.result),
    homePoints: toNumber(entity.home_points),
    awayPoints: toNumber(entity.away_points),
    homeInnings: toNumber(entity.home_innings),
    awayInnings: toNumber(entity.away_innings),
    homeHighRun: toNumber(entity.home_high_run),
    awayHighRun: toNumber(entity.away_high_run),
    tableSize: readString(entity.table_size),
    homePlayer,
    awayPlayer,
  };
};

/** Mirrors admin computeTeamPointsFromBoardPoints (league points from board points). */
/** Κλειδιά ομίλου που δηλώνουν τελική φάση (νοκ-άουτ) — δεν είναι όμιλοι βαθμολογίας. */
const PLAYOFF_GROUP_KEYS = ["QF", "SF", "F", "PO"];

export const computeTeamPointsFromBoardPoints = (boardPoints: number): number => {
  if (boardPoints > 4) return 2;
  if (boardPoints === 4) return 1;
  return 0;
};

/** Mirrors admin formatAvg (3-Cushion biathlon board: caroms stored x4). */
export const formatAvg = (points: number, innings: number, caromBoard = false): string => {
  if (!innings || innings <= 0) return "-";
  const base = caromBoard ? points / 4 : points;
  const avg = base / innings;
  return avg.toFixed(3);
};

/**
 * Οι πόντοι αγώνα (2/1/0) ενός board. Κρίνει ΠΡΩΤΑ το `result` που κρατά το BT:
 * έτσι μετριέται σωστά και το «άνευ αγώνα» (F.F.), όπου δεν υπάρχουν νούμερα αθλητών.
 */
export const boardPointsOf = (set: TeamMatchSet): { home: number; away: number } => {
  const result = String(set.result ?? "").trim().toLowerCase();
  if (result === "home_win") return { home: 2, away: 0 };
  if (result === "away_win") return { home: 0, away: 2 };
  if (result === "draw") return { home: 1, away: 1 };
  const home = set.homePoints ?? 0;
  const away = set.awayPoints ?? 0;
  if (home === 0 && away === 0) return { home: 0, away: 0 };
  if (home > away) return { home: 2, away: 0 };
  if (away > home) return { home: 0, away: 2 };
  return { home: 1, away: 1 };
};

/**
 * Board «άνευ αγώνα»: βγήκε νικητής αλλά δεν υπάρχουν νούμερα αθλητών
 * (ούτε πόντοι, ούτε ονόματα) — δηλαδή η μία ομάδα δεν κατέβηκε.
 */
export const isForfeitBoard = (set: TeamMatchSet): boolean => {
  const result = String(set.result ?? "").trim().toLowerCase();
  if (result !== "home_win" && result !== "away_win") return false;
  const home = set.homePoints ?? 0;
  const away = set.awayPoints ?? 0;
  // Αρκεί Ο ΕΝΑΣ να λείπει: στην Πορτογαλία η απουσία δηλώνεται ως board 0-0 με
  // όνομα «FC» στη μία πλευρά, οπότε το παλιό «λείπουν και οι δύο» το έριχνε έξω.
  if (home === 0 && away === 0 && (!set.homePlayer || !set.awayPlayer)) return true;
  // Board «άνευ αγώνα» με ονόματα αλλά χωρίς νούμερα (Ελλάδα: το φύλλο γράφει «FF» ή
  // δίνει 2-0 χωρίς πόντοι/στροφές). Χωρίς στροφές δεν παίχτηκε ποτέ σανίδα.
  return home === 0 && away === 0 && (set.homeInnings ?? 0) === 0 && (set.awayInnings ?? 0) === 0;
};

/** Board χωρίς νούμερα αθλητών: 2-0 στον παρόντα, 8-0 στην ομάδα στους 4 αγώνες. */
/**
 * Συντελεστές μετατροπής μέσου όρου στο μεγαλύτερο τραπέζι (3,10 m) — FFB Code Sportif
 * 2026-2027, άρθρο 3.2.01 §2 «Correspondance entre formats». Όπου η διοργάνωση δεν δίνει
 * μέγεθος τραπεζιού, ο συντελεστής είναι 1 και δεν αλλάζει τίποτα.
 */
const TABLE_COEFFICIENTS: Record<string, number> = {
  "3.10": 1,
  "2.80": 0.86,
  "2.60": 0.7826,
  "2.40": 0.74347,
};

/** «2m80GC» → «2.80» (το «GC» = grands coins, δεν αλλάζει το μέγεθος). */
export const tableSizeMeters = (label: string | null | undefined): string | null => {
  // Η FFB γράφει «2m80», άλλες πηγές «2,80» ή «2.80» — δέξου και τα τρία.
  const match = (label ?? "").match(/(\d)\s*[.,m]\s*(\d{2})/i);
  return match ? `${match[1]}.${match[2]}` : null;
};

export const tableCoefficient = (label: string | null | undefined): number => {
  const meters = tableSizeMeters(label);
  if (!meters) return 1;
  return TABLE_COEFFICIENTS[meters] ?? 1;
};

/**
 * Πόντοι ομάδας σε έναν αγώνα με τους πόντους των boards μικρότερου τραπεζιού
 * μετατρεπόμενους στο 3,10 m. Ίδιο αποτέλεσμα με το raw όταν δεν υπάρχει μέγεθος τραπεζιού.
 */
export const weightedTeamPoints = (match: NormalizedTeamMatch, side: "home" | "away"): number => {
  const base = side === "home" ? match.computed.homeTotalPoints : match.computed.awayTotalPoints;
  let delta = 0;
  match.sets.forEach((set) => {
    const coefficient = tableCoefficient(set.tableSize);
    if (coefficient === 1) return;
    const points = (side === "home" ? set.homePoints : set.awayPoints) ?? 0;
    delta += points * (coefficient - 1);
  });
  return base + delta;
};

/** Έστω ένα board σε τραπέζι μικρότερο του 3,10 m → ο Μ.Ο. χρειάζεται επεξήγηση. */
export const matchHasConvertedTable = (match: NormalizedTeamMatch): boolean =>
  match.sets.some((set) => tableCoefficient(set.tableSize) !== 1);

/** Σύντομη ετικέτα για κελί πίνακα: «3,10 m» / «2,80 m». */
export const tableSizeLabel = (label: string | null | undefined): string | null => {
  const meters = tableSizeMeters(label);
  return meters ? `${meters.replace(".", ",")} m` : null;
};

export const matchBoardPointsOf = (sets: TeamMatchSet[]): { home: number; away: number } =>
  sets.reduce(
    (total, set) => {
      const bp = boardPointsOf(set);
      return { home: total.home + bp.home, away: total.away + bp.away };
    },
    { home: 0, away: 0 },
  );

const computeMatchTotals = (
  sets: TeamMatchSet[],
  opts?: { biathlon?: boolean },
): MatchComputed => {
  let homeTotalPoints = 0;
  let awayTotalPoints = 0;
  let homeTotalInnings = 0;
  let awayTotalInnings = 0;
  let homeHighRun = 0;
  let awayHighRun = 0;
  let homeBoardPoints = 0;
  let awayBoardPoints = 0;
  let homeCaromPoints = 0;
  let awayCaromPoints = 0;

  sets.forEach((s) => {
    const hp = s.homePoints ?? 0;
    const ap = s.awayPoints ?? 0;
    homeTotalPoints += hp;
    awayTotalPoints += ap;
    homeTotalInnings += s.homeInnings ?? 0;
    awayTotalInnings += s.awayInnings ?? 0;
    homeHighRun = Math.max(homeHighRun, s.homeHighRun ?? 0);
    awayHighRun = Math.max(awayHighRun, s.awayHighRun ?? 0);

    // Biathlon: board 2 is the 3-Cushion board (caroms stored x4).
    if (opts?.biathlon && s.boardIndex === 2) {
      homeCaromPoints += hp;
      awayCaromPoints += ap;
    }

    if (hp === 0 && ap === 0 && !isForfeitBoard(s)) return;
    const bp = boardPointsOf(s);
    homeBoardPoints += bp.home;
    awayBoardPoints += bp.away;
  });

  // Biathlon (C/27): winner = higher TOT (5P + 3C points, first to 200 wins),
  // NOT board points. Match points 2/1/0 by total points.
  let homeTeamPoints: number;
  let awayTeamPoints: number;
  if (opts?.biathlon) {
    if (homeTotalPoints === awayTotalPoints) {
      homeTeamPoints = 1;
      awayTeamPoints = 1;
    } else if (homeTotalPoints > awayTotalPoints) {
      homeTeamPoints = 2;
      awayTeamPoints = 0;
    } else {
      homeTeamPoints = 0;
      awayTeamPoints = 2;
    }
  } else {
    homeTeamPoints = computeTeamPointsFromBoardPoints(homeBoardPoints);
    awayTeamPoints = computeTeamPointsFromBoardPoints(awayBoardPoints);
  }

  return {
    homeTotalPoints,
    awayTotalPoints,
    homeTotalInnings,
    awayTotalInnings,
    homeHighRun,
    awayHighRun,
    homeBoardPoints,
    awayBoardPoints,
    homeCaromPoints,
    awayCaromPoints,
    homeTeamPoints,
    awayTeamPoints,
    boardCount: sets.length,
  };
};

const normalizeTeamMatch = (raw: unknown, opts?: { biathlon?: boolean }): NormalizedTeamMatch | null => {
  const entity = flatten(raw);
  const homeTeam = flatten(entity.home_team);
  const awayTeam = flatten(entity.away_team);
  const winnerTeam = flatten(entity.winner_team);

  const sets = unwrapRelationArray(entity.sets)
    .map(normalizeTeamMatchSet)
    .filter((s): s is TeamMatchSet => Boolean(s))
    .sort((a, b) => (a.boardIndex ?? 0) - (b.boardIndex ?? 0));

  const computed = computeMatchTotals(sets, opts);

  return {
    id: toNumber(entity.id),
    documentId: readString(entity.documentId),
    stage: readString(entity.stage) || "-",
    groupKey: readString(entity.group_key) || "-",
    round: toNumber(entity.round),
    status: readString(entity.status) || "-",
    matchDate: readString(entity.match_date),
    homeTeamName: readString(homeTeam.name) || "-",
    awayTeamName: readString(awayTeam.name) || "-",
    homeTeamId: toNumber(homeTeam.id),
    awayTeamId: toNumber(awayTeam.id),
    winnerTeamName: readString(winnerTeam.name),
    sets,
    computed,
  };
};

export const fetchTeamMatches = async (
  tournamentDocumentId: string,
  opts?: { biathlon?: boolean },
): Promise<NormalizedTeamMatch[]> => {
  if (!tournamentDocumentId) return [];
  const params = new URLSearchParams();
  params.set("filters[team_tournament][documentId][$eq]", tournamentDocumentId);
  params.set("populate[home_team][fields][0]", "name");
  params.set("populate[away_team][fields][0]", "name");
  params.set("populate[winner_team][fields][0]", "name");
  params.set("populate[sets][fields][0]", "board_index");
  params.set("populate[sets][fields][1]", "result");
  params.set("populate[sets][fields][2]", "home_points");
  params.set("populate[sets][fields][3]", "away_points");
  params.set("populate[sets][fields][4]", "home_innings");
  params.set("populate[sets][fields][5]", "away_innings");
  params.set("populate[sets][fields][6]", "home_high_run");
  params.set("populate[sets][fields][7]", "away_high_run");
  params.set("populate[sets][fields][8]", "table_size");
  // Και τα δύο ονόματα + documentId: το ένα δίνει το όνομα ανάλογα με τη διοργάνωση,
  // το άλλο τον σύνδεσμο προς το προφίλ του αθλητή (/players/[id]).
  params.set("populate[sets][populate][home_player][fields][0]", "full_name");
  params.set("populate[sets][populate][home_player][fields][1]", "full_name_en");
  params.set("populate[sets][populate][home_player][fields][2]", "documentId");
  params.set("populate[sets][populate][away_player][fields][0]", "full_name");
  params.set("populate[sets][populate][away_player][fields][1]", "full_name_en");
  params.set("populate[sets][populate][away_player][fields][2]", "documentId");
  // Το αριθμητικό id έρχεται από το Strapi χωρίς να ζητηθεί — το κρατάει ο normalizer
  // (`toNumber(player.id)`) για τους συνδέσμους `/players/{id}-{όνομα}`.
  params.set("fields[0]", "stage");
  params.set("fields[1]", "group_key");
  params.set("fields[2]", "round");
  params.set("fields[3]", "status");
  params.set("fields[4]", "match_date");
  params.set("pagination[pageSize]", "500");
  params.set("sort[0]", "stage:asc");
  params.set("sort[1]", "group_key:asc");
  params.set("sort[2]", "round:asc");
  params.set("sort[3]", "id:asc");
  const json = await fetchPublic(`/api/team-matches?${params.toString()}`);
  return readList(json)
    .map((raw) => normalizeTeamMatch(raw, opts))
    .filter((m): m is NormalizedTeamMatch => Boolean(m));
};

// ---------------------------------------------------------------------------
// Standings (mirrors admin + Strapi lifecycle exactly)
// ---------------------------------------------------------------------------

export const computeStandingsByGroup = (
  matches: NormalizedTeamMatch[],
  opts?: {
    biathlon?: boolean;
    points?: { win?: number; draw?: number; loss?: number };
    tiebreak?: TiebreakMode;
  },
): Record<string, ComputedStandingRow[]> => {
  // Σχήμα βαθμών: default 2/1/0, override από το config της διοργάνωσης (FPB = 3/2/1).
  const winPts = Number.isFinite(Number(opts?.points?.win)) ? Number(opts?.points?.win) : 2;
  const drawPts = Number.isFinite(Number(opts?.points?.draw)) ? Number(opts?.points?.draw) : 1;
  const lossPts = Number.isFinite(Number(opts?.points?.loss)) ? Number(opts?.points?.loss) : 0;
  const tiebreak = opts?.tiebreak === "points" ? "points" : "diff";
  const byGroup = new Map<string, Map<string, ComputedStandingRow>>();

  const ensure = (
    teamId: number | null,
    teamName: string,
    groupKey: string,
  ): ComputedStandingRow => {
    if (!byGroup.has(groupKey)) byGroup.set(groupKey, new Map());
    const map = byGroup.get(groupKey)!;
    const key = teamId === null ? teamName || "-" : String(teamId);
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        teamId,
        teamName: teamName || "-",
        matchesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        leaguePoints: 0,
        framesFor: 0,
        framesAgainst: 0,
        frameDiff: 0,
        pointsFor: 0,
        pointsForWeighted: 0,
        pointsAgainst: 0,
        inningsFor: 0,
        caromPointsFor: 0,
        caromPointsAgainst: 0,
        avg: 0,
        highestRun: 0,
      };
      map.set(key, row);
    }
    return row;
  };

  matches.forEach((m) => {
    const groupKey = m.groupKey || "-";
    const home = ensure(m.homeTeamId, m.homeTeamName, groupKey);
    const away = ensure(m.awayTeamId, m.awayTeamName, groupKey);

    // Only completed matches count toward the standings
    if (m.status !== "completed") return;

    const homeFrames = m.computed.homeBoardPoints;
    const awayFrames = m.computed.awayBoardPoints;
    // Biathlon: board points are irrelevant for W/D/L — winner is TOT-based
    // (computed.homeTeamPoints already encodes 2/1/0 from total points).
    const homePts = m.computed.homeTeamPoints;
    const awayPts = m.computed.awayTeamPoints;

    home.matchesPlayed += 1;
    away.matchesPlayed += 1;

    home.framesFor += homeFrames;
    home.framesAgainst += awayFrames;
    away.framesFor += awayFrames;
    away.framesAgainst += homeFrames;

    home.pointsFor += m.computed.homeTotalPoints;
    home.pointsAgainst += m.computed.awayTotalPoints;
    away.pointsFor += m.computed.awayTotalPoints;
    away.pointsAgainst += m.computed.homeTotalPoints;

    home.pointsForWeighted += weightedTeamPoints(m, "home");
    away.pointsForWeighted += weightedTeamPoints(m, "away");

    home.caromPointsFor += m.computed.homeCaromPoints;
    home.caromPointsAgainst += m.computed.awayCaromPoints;
    away.caromPointsFor += m.computed.awayCaromPoints;
    away.caromPointsAgainst += m.computed.homeCaromPoints;

    home.inningsFor += m.computed.homeTotalInnings;
    away.inningsFor += m.computed.awayTotalInnings;

    home.highestRun = Math.max(home.highestRun, m.computed.homeHighRun);
    away.highestRun = Math.max(away.highestRun, m.computed.awayHighRun);

    // League points — biathlon: TOT-based (2/1/0)· αλλιώς board points με το σχήμα
    // της διοργάνωσης (default 2/1/0, FPB 3/2/1 όπου και η ήττα δίνει βαθμό).
    if (opts?.biathlon) {
      if (homePts === awayPts) {
        home.draws += 1;
        away.draws += 1;
        home.leaguePoints += 1;
        away.leaguePoints += 1;
      } else if (homePts > awayPts) {
        home.wins += 1;
        away.losses += 1;
        home.leaguePoints += 2;
      } else {
        away.wins += 1;
        home.losses += 1;
        away.leaguePoints += 2;
      }
    } else if (homeFrames === awayFrames) {
      home.draws += 1;
      away.draws += 1;
      home.leaguePoints += drawPts;
      away.leaguePoints += drawPts;
    } else if (homeFrames > awayFrames) {
      home.wins += 1;
      away.losses += 1;
      home.leaguePoints += winPts;
      away.leaguePoints += lossPts;
    } else {
      away.wins += 1;
      home.losses += 1;
      away.leaguePoints += winPts;
      home.leaguePoints += lossPts;
    }
  });

  const out: Record<string, ComputedStandingRow[]> = {};
  byGroup.forEach((map, groupKey) => {
    const list = Array.from(map.values());
    list.forEach((r) => {
      r.frameDiff = r.framesFor - r.framesAgainst;
      // Biathlon: avg = 3C caroms / 3C innings (3C points stored x4).
      // The 5-Pins board contributes no innings (and no avg).
      r.avg =
        opts?.biathlon
          ? r.inningsFor > 0
            ? r.caromPointsFor / 4 / r.inningsFor
            : 0
          : r.inningsFor > 0
            ? r.pointsForWeighted / r.inningsFor
            : 0;
    });
    // Ισοβαθμία:
    // - πρότυπο πρωτάθλημα: βαθμοί → διαφορά πόντων → Μ.Ο. → σερί (ίδιο με τη Strapi)
    // - `config.tiebreak = "points"` (KNBB): βαθμοί → σύνολο πόντων (PP) → Μ.Ο. → σερί
    // - biathlon (C/27): MP → direct → P+/P- (Μ.Ο. πόντων) → διαφορά πόντων
    list.sort((a, b) => {
      if (b.leaguePoints !== a.leaguePoints) return b.leaguePoints - a.leaguePoints;
      if (opts?.biathlon) {
        const pa = a.pointsAgainst > 0 ? a.pointsFor / a.pointsAgainst : a.pointsFor;
        const pb = b.pointsAgainst > 0 ? b.pointsFor / b.pointsAgainst : b.pointsFor;
        if (pb !== pa) return pb - pa;
        const da = a.pointsFor - a.pointsAgainst;
        const db = b.pointsFor - b.pointsAgainst;
        if (db !== da) return db - da;
        return b.highestRun - a.highestRun;
      }
      // Ισοβαθμία πόντων: η KNBB κρίνει με το σύνολο πόντων (PP / framesFor), οι άλλες με τη διαφορά.
      if (tiebreak === "points") {
        if (b.framesFor !== a.framesFor) return b.framesFor - a.framesFor;
      } else if (b.frameDiff !== a.frameDiff) {
        return b.frameDiff - a.frameDiff;
      }
      if (b.avg !== a.avg) return b.avg - a.avg;
      return b.highestRun - a.highestRun;
    });
    out[groupKey] = list;
  });
  return out;
};

// ---------------------------------------------------------------------------
// Detail bundle
// ---------------------------------------------------------------------------

export const fetchTeamTournamentDetail = async (
  documentId: string,
): Promise<TeamTournamentDetail | null> => {
  if (!documentId) return null;
  const summary = await fetchTeamTournamentByDocumentId(documentId);
  if (!summary) return null;
  const biathlon = summary.config?.mode === "biathlon";
  const [groups, matches] = await Promise.all([
    fetchTeamGroups(documentId),
    fetchTeamMatches(documentId, { biathlon }),
  ]);
  const teamIds = new Set<number>();
  const teamDocumentIds: string[] = [];
  for (const group of groups) {
    for (const team of group.teams) {
      if (team.id !== null) teamIds.add(team.id);
      if (team.documentId) teamDocumentIds.push(team.documentId);
    }
  }
  // Ρόστερ: «ποιοι αθλητές συμμετέχουν στην ομάδα» — από τη σεζόν της διοργάνωσης
  // (π.χ. 2026 → «2026-2027»), με πτώση στη σεζόν που υπάρχει αν λείψει.
  const seasonLabel = summary.season ? `${summary.season}-${summary.season + 1}` : null;
  const rosters = await fetchTeamRosters(teamDocumentIds, seasonLabel);
  // Η βαθμολογία βγαίνει ΜΟΝΟ από αγώνες ομίλων· τα play-off (QF/SF/F) δεν είναι όμιλος και
  // θα πρόσθεταν πίνακα με 8 ομάδες στο μηδέν.
  const groupStageMatches = matches.filter(
    (m) => m.stage !== "ko" && !PLAYOFF_GROUP_KEYS.includes(m.groupKey ?? ""),
  );
  const standingsByGroup = computeStandingsByGroup(groupStageMatches, {
    biathlon,
    points: summary.config?.points as { win?: number; draw?: number; loss?: number } | undefined,
    tiebreak: resolveTiebreakMode(summary.config),
  });
  const qualificationPlayed = toNumber(summary.config?.qualificationPlayed);
  const qualificationStandings =
    qualificationPlayed === null
      ? null
      : (() => {
          // Ποιοι δεν προκρίθηκαν: η τελευταία ομάδα κάθε ομίλου με 8 ομάδες (υποβιβασμός).
          // Οι αγώνες τους δεν μετράνε στην κατάταξη πριν τα play-off — αλλιώς οι υπόλοιπες
          // θα είχαν 2 αγώνες λιγότερους από αυτές που έπαιξαν play-off.
          const dropped = new Set<string>();
          for (const group of groups) {
            if (group.teams.length < 8) continue;
            const list = standingsByGroup[group.groupKey] ?? [];
            const last = list[list.length - 1];
            if (last) dropped.add(last.teamName);
          }
          // ΔΕΝ κόβουμε με αριθμό αγωνιστικής: στους ομίλους των 7 ομάδων οι 12 αγώνες
          // απλώνονται σε 14 αγωνιστικές (με ρεπό), άρα «round ≤ N» θα έκοβε κανονικούς αγώνες.
          const kept = groupStageMatches.filter(
            (m) => !dropped.has(m.homeTeamName) && !dropped.has(m.awayTeamName),
          );
          return computeStandingsByGroup(kept, {
            biathlon,
            points: summary.config?.points as { win?: number; draw?: number; loss?: number } | undefined,
            tiebreak: resolveTiebreakMode(summary.config),
          });
        })();
  return {
    summary: { ...summary, teamCount: teamIds.size },
    groups,
    matches,
    standingsByGroup,
    qualificationStandings,
    rosters,
  };
};
