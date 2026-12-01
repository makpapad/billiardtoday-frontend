"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowUp } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { DataMethodologyNote } from "@/components/public/DataMethodologyNote";
import { HeroMenuButton } from "@/components/tournaments/HeroMenuButton";
import { TournamentInfoPanel } from "@/components/tournaments/TournamentInfoPanel";
import {
  HeroMenuHelpProvider,
  HeroMenuHelpStrip,
} from "@/components/tournaments/HeroMenuHelp";
import { TournamentFollowButton } from "@/components/tournaments/TournamentFollowButton";
import { usePageLabels } from "@/contexts/PageLanguageContext";
import { LiveScoreBoardCard } from "@/components/LiveScoreBoardCard";
import {
  LiveStatsHighlightModal,
  type LiveScoreItem,
} from "@/components/live/LiveClubView";
import {
  LiveVideoDrawer,
  type DrawerLaunchOrigin,
  type LiveVideoDrawerSession,
} from "@/components/live/LiveVideoDrawer";
import type { LiveSessionItem } from "@/components/live/types";
import {
  TournamentEventsContent,
  formatDeclaredWallClockInViewerZone,
} from "@/app/tournaments/events/TournamentEventsContent";
import type { RankingSeriesData } from "@/lib/rankings";
import { resolveMediaUrl as resolveConfiguredMediaUrl } from "@/lib/mediaUrl";
import type { TournamentEventSummary } from "@/lib/tournaments";
import { buildTournamentHref, buildTournamentSlug } from "@/lib/tournaments";
import { federationWebsiteCredit } from "@/lib/dataSource";
import type {
  EventApiResponse,
  GroupStanding,
  NormalizedEventStage,
  NormalizedTimetableSlot,
  StageMatchGroup,
  StrapiFinalResult,
  StrapiGroup,
  StrapiResult,
} from "@/app/tournaments/events/types";
import {
  buildGroupStandings,
  buildStageMatchGroups,
  formatAverage,
  formatDateForTable,
  formatNumberValue,
  formatRecord,
  hasPlayedStageMatch,
  isPlaceholderLocalKey,
  normalizeEntity,
  normalizeGroup,
  normalizeResult,
  toNumber,
  toRelationArray,
} from "@/app/tournaments/events/utils";
import { normalizeWebSocketUrl } from "@/hooks/useLiveScore";
import { getCountryFlagCdnUrl } from "@/lib/countryFlags";
import { getCountryTimezone } from "@/lib/countryTimezones";
import { normalizeMediaUrl } from "@/lib/liveSessions";
import { normalizeLiveVideoEntries } from "@/lib/liveVideos";
import {
  TournamentAdsStrip,
  futureOfBilliardsAds,
  masterLeagueAds,
} from "@/components/tournaments/TournamentAdsStrip";
import { RichDescription } from "@/components/tournaments/RichDescription";
import { toPlainText } from "@/lib/richText";
import { buildExternalLiveTablesHref } from "@/lib/externalLiveTables";
import {
  buildTournamentDateRangeLabel,
  buildTournamentLocationLabel,
  buildTournamentOverviewParagraphs,
  buildTournamentTitle,
  buildTournamentVenueLabel,
  formatTournamentDate,
  resolveTournamentSeasonLabel,
} from "@/lib/tournamentSeo";
import { isNationalFederationLevel } from "@/lib/playerNameVariant";
import { dayInWindows, extractDateSearch, isoDayOf } from "@/lib/dateSearch";

type Props = {
  summary: TournamentEventSummary;
  embedded?: boolean;
  initialEventData?: EventApiResponse | null;
  initialSeriesData?: RankingSeriesData | null;
  preferredStageDocumentId?: string | null;
  preferredGroupParam?: string | null;
  preferredMatchParam?: string | null;
  /** Server-rendered περιεχόμενο (τελική κατάταξη + συμμετέχοντες) που μπαίνει ΜΕΣΑ
   * στο «Tournament Overview» — ένα ανοιγόμενο σημείο αντί για δύο κουτιά. */
  seoSection?: ReactNode;
  /** Server-rendered γράφημα μέσου όρου ανά φάση: ζει ΕΞΩ από το ανοιγόμενο
   *  «Tournament Overview» ώστε να φαίνεται με την πρώτη ματιά (χωρίς κλικ). */
  stageChart?: ReactNode;
  /**
   * Server-rendered «Tournament news»: τα άρθρα της διοργάνωσης με την ΙΔΙΑ κάρτα
   * που έχει το `/news`. Μπαίνει στην καρτέλα 📰 News (panel mode `news`), όχι κάτω
   * από κάθε καρτέλα. Μένει πάντα στο DOM (κρυμμένο με `hidden` όταν η καρτέλα δεν
   * είναι ενεργή) ώστε ο crawler να βλέπει τους συνδέσμους προς τα άρθρα.
   */
  newsSection?: ReactNode;
  /** Πόσα άρθρα αναφέρουν τη διοργάνωση. >0 → εμφανίζεται το 📰 κουμπί στο hero
   *  που ανοίγει την καρτέλα «Tournament news». */
  relatedNewsCount?: number;
  /** Με ποια καρτέλα ανοίγει η σελίδα (π.χ. `/timetable` → `timetable`). */
  initialPanel?: "stages" | "finals" | "gallery" | "timetable" | "participants" | "info" | "news";
  /**
   * Βάση για τα URL των καρτελών (`/tournaments/<slug>`). Όταν δίνεται, το κουμπί
   * «Time Table» γίνεται πραγματικός σύνδεσμος, ώστε η Google να φτάνει στη σελίδα
   * χωρίς κλικ σε JavaScript κουμπί.
   */
  panelBasePath?: string | null;
};

type TournamentLiveScreen = {
  screenId: string;
  screenName: string;
  isActive: boolean;
  tournamentId: string;
  lastUpdate?: string;
};

type EventLiveSession = LiveSessionItem & {
  documentId: string;
  eventId: string | null;
  eventStageId: string | null;
  groupNumber: number | null;
  tableNumber?: string | number | null;
  screenIdentifier: string | null;
  player1DocumentId: string | null;
  player2DocumentId: string | null;
  player1Name: string | null;
  player2Name: string | null;
  sessionStatus: string | null;
};

type TournamentGalleryImage = {
  id: string;
  mediaId: number | null;
  name: string;
  alt: string | null;
  caption: string | null;
  capturedAt: string | null;
  previewUrl: string | null;
  originalUrl: string | null;
};

type TournamentGallerySectionVideo = {
  id: string;
  title: string;
  kind: "youtube" | "upload" | "soop";
  createdAt: string | null;
  youtubeUrl: string | null;
  soopUrl: string | null;
  videoId: string | null;
  mediaId: number | null;
  fileUrl: string | null;
  fileName: string | null;
};

type TournamentGalleryVideoFile = {
  id: string;
  mediaId: number | null;
  name: string;
  createdAt: string | null;
  fileUrl: string | null;
  mime: string | null;
};

type TournamentGallerySection = {
  key: string;
  title: string;
  stageDocumentId: string | null;
  images: TournamentGalleryImage[];
  videos: TournamentGallerySectionVideo[];
};

const buildEventShellFromSummary = (
  summary: TournamentEventSummary,
): EventApiResponse => ({
  data: {
    documentId: summary.documentId,
    title: summary.title,
    season: summary.season,
    start_date: summary.startDate,
    end_date: summary.endDate,
    game_type: summary.gameType,
    ruleset_key: summary.rulesetKey ?? null,
    event_stages: summary.stages.map((stage, index) => ({
      id: stage.documentId,
      documentId: stage.documentId,
      title: stage.title,
      start_date: stage.startDate,
      end_date: stage.endDate,
      order: stage.order ?? index + 1,
      is_final: stage.isFinal,
      stage_type: stage.stageType ?? null,
      groups: [],
      results: [],
    })),
    results_final: [],
    timetable_slots: [],
    gallery_images: [],
    gallery_video_files: [],
    gallery_videos: [],
    gallery_sections: [],
    players: [],
  },
});

const GENERAL_SECTION_KEY = "general";
const TOURNAMENT_ADS_SLUG = "longoni-next-gen-grand-prix-3-cushion-u21-2026";
/** Οι χορηγοί του Future of Billiards εμφανίζονται ΠΑΝΩ από το Tournament Overview. */
const FOB_ADS_SLUG = "the-future-of-billiards-2026-pulderbos-2026";
const MASTER_LEAGUE_ADS_SLUG = "master-league-1o-toyrnoya-2026-2027-2026";
type KoRankingRound = "opening-final" | "r16-final" | "r32" | "r16" | "qf" | "sf" | "final";
const GALLERY_IMAGE_BATCH_SIZE = 12;
const ALL_TIMETABLE_PHASE_KEY = "all";

type TimetablePhaseTab = {
  key: string;
  label: string;
  count: number;
  order: number;
  firstSlotIndex: number;
};

// Ίδιο σύνολο με το utils (`BRACKET_STAGE_TYPES_SET`). Το «brackets» είναι ο
// τύπος που γράφει ο generator των φάσεων πυραμίδας: χωρίς αυτό το round
// dropdown έδειχνε επιλογή αλλά το αίτημα πήγαινε πάντα χωρίς `?round`.
const isBracketStageType = (stageType: string | null | undefined) =>
  stageType === "single_elimination" ||
  stageType === "double_elimination" ||
  stageType === "brackets" ||
  stageType === "bracket" ||
  stageType === "knockout";

const getStageRankingRoundParam = (
  stage: NormalizedEventStage | null | undefined,
  round: KoRankingRound | null,
) => {
  if (!stage || !stage.isFinal || !isBracketStageType(stage.stageType)) return null;
  return round;
};

const getEventDataStageRankingRoundParam = (
  eventData: EventApiResponse | null,
  stageDocumentId: string | null | undefined,
  round: KoRankingRound | null,
) => {
  if (!stageDocumentId) return null;
  const stage = toRelationArray(eventData?.data?.event_stages)
    .map((entry, index) => {
      const normalizedStage = normalizeEntity(entry, `stage-${index}`);
      return {
        documentId: normalizedStage.documentId,
        isFinal: Boolean(normalizedStage.is_final),
        stageType:
          typeof normalizedStage.stage_type === "string"
            ? normalizedStage.stage_type.trim().toLowerCase()
            : null,
      };
    })
    .find((entry) => entry.documentId === stageDocumentId);

  if (!stage?.isFinal || !isBracketStageType(stage.stageType)) return null;
  return round;
};

const normalizeGalleryVideoEntries = (value: unknown) => {
  if (!Array.isArray(value)) return [];

  return value
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const record = item as Record<string, unknown>;
      const mediaId =
        toNumber(record.mediaId) ??
        toNumber(record.videoMediaId) ??
        toNumber(record.fileId);
      const youtubeUrl =
        typeof record.youtubeUrl === "string" && record.youtubeUrl.trim()
          ? record.youtubeUrl.trim()
          : typeof record.url === "string" && record.url.trim()
            ? record.url.trim()
            : null;
      const title =
        typeof record.title === "string" && record.title.trim()
          ? record.title.trim()
          : typeof record.label === "string" && record.label.trim()
            ? record.label.trim()
            : "";
      const explicitKind =
        typeof record.kind === "string" && record.kind.trim()
          ? record.kind.trim().toLowerCase()
          : "";
      const soopUrl =
        typeof record.soopUrl === "string" && record.soopUrl.trim()
          ? record.soopUrl.trim()
          : explicitKind === "soop" &&
              typeof record.url === "string" &&
              record.url.trim()
            ? record.url.trim()
            : null;

      if (mediaId !== null) {
        return {
          id:
            typeof record.id === "string" && record.id.trim()
              ? record.id.trim()
              : `gallery-upload-${index + 1}`,
          title,
          kind: "upload" as const,
          mediaId,
          youtubeUrl: null,
          soopUrl: null,
        };
      }

      if (soopUrl) {
        return {
          id:
            typeof record.id === "string" && record.id.trim()
              ? record.id.trim()
              : `gallery-soop-${index + 1}`,
          title,
          kind: "soop" as const,
          mediaId: null,
          youtubeUrl: null,
          soopUrl,
          videoId: undefined,
        };
      }

      const normalizedYoutube = normalizeLiveVideoEntries([record])[0] ?? null;
      if (!normalizedYoutube || !normalizedYoutube.videoId) return null;

      return {
        id:
          typeof record.id === "string" && record.id.trim()
            ? record.id.trim()
            : normalizedYoutube.id,
        title: title || normalizedYoutube.title || normalizedYoutube.label || "",
        kind: "youtube" as const,
        mediaId: null,
        youtubeUrl: youtubeUrl ?? normalizedYoutube.youtubeUrl ?? null,
        soopUrl: null,
        videoId: normalizedYoutube.videoId,
      };
    })
    .filter(Boolean) as Array<{
    id: string;
    title: string;
    kind: "youtube" | "upload" | "soop";
    mediaId: number | null;
    youtubeUrl: string | null;
    soopUrl: string | null;
    videoId?: string;
  }>;
};

const formatGalleryCapturedAt = (value: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

type WsTournamentPayload = {
  type?: string;
  clubId?: string | null;
  eventId?: string | null;
  stageId?: string | null;
  reason?: string | null;
  screenId?: string;
  screenIdentifier?: string | null;
  sessionId?: string | number | null;
  ended?: boolean;
  isRunning?: boolean;
  activePlayer?: number | null;
  current?: "A" | "B" | null;
  progress?: number;
  innings?: number | null;
  totalBlocks?: number | null;
  gameDurationSeconds?: number | null;
  targetPoints?: number | null;
  targetPointsP1?: number | null;
  targetPointsP2?: number | null;
  matchSheet?: unknown;
  matchSheetJson?: unknown;
  sheet?: unknown;
  inningsDetail?: unknown;
  liveVideos?: unknown;
  delaySeconds?: number;
  ts?: number;
  session?: Record<string, any>;
  players?: Array<{
    name?: string | null;
    full_name?: string | null;
    full_name_en?: string | null;
    country?: string | null;
    points?: number | null;
    run?: number | null;
    liveRun?: number | null;
    innings?: number | null;
    hr?: number | null;
    hr2?: number | null;
    avgFormatted?: string | null;
    accPercent?: number | null;
    playerTimeSeconds?: number | null;
    secondsPerInning?: number | null;
    targetPoints?: number | null;
    target_points?: number | null;
    photoUrl?: string | null;
    photo?: string | null;
    avatarUrl?: string | null;
    imageUrl?: string | null;
    photoMainUrl?: string | null;
    photo_main?: string | null;
    timeoutsUsed?: number | null;
    timeouts?: number | null;
    maxTimeouts?: number | null;
  }>;
};

type GroupPopoverData = {
  title: string;
  standings: GroupStanding[];
  matches: StageMatchGroup["matches"];
};

type TournamentParticipantRow = {
  id: string;
  documentId: string | null;
  name: string;
  /** Το όνομα στη γλώσσα του αθλητή (`full_name`), όταν διαφέρει από το international. */
  nameNative: string | null;
  country: string | null;
  photoUrl: string | null;
  birthDate: string | null;
  registrationOrder: number;
  stableDisplayNumber: number;
  seriesRank: number | null;
  seriesTotalPoints: number;
};

type GroupLabelMode = "numbers" | "letters";

/**
 * Αναζήτηση συμμετοχών: αγνοεί τόνους/κεφαλαία/τελικό σίγμα και ψάχνει ταυτόχρονα
 * στο native όνομα, στο international και στη χώρα (και στα ελληνικά→λατινικά).
 */
const SEARCH_GREEK_TO_LATIN: Record<string, string> = {
  α: "a", β: "v", γ: "g", δ: "d", ε: "e", ζ: "z", η: "i", θ: "th", ι: "i", κ: "k",
  λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t",
  υ: "y", φ: "f", χ: "ch", ψ: "ps", ω: "o",
};

const foldSearchText = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ς/gi, "σ")
    .toLowerCase();

const transliterateSearchText = (value: unknown) =>
  foldSearchText(value)
    .split("")
    .map((char) => SEARCH_GREEK_TO_LATIN[char] ?? char)
    .join("");

const buildParticipantSearchHaystack = (row: TournamentParticipantRow) =>
  [
    foldSearchText(row.name),
    foldSearchText(row.nameNative),
    transliterateSearchText(row.name),
    transliterateSearchText(row.nameNative),
    foldSearchText(row.country),
  ].join(" | ");

/**
 * Δέχεται και τις διαδρομές με πρόθεμα `/embed` — μέσα στο πλαίσιο το «Live video»
 * ανοίγει το `/embed/tournaments/live/youtube` και το `returnTo` πρέπει να μπει κι εκεί.
 */
const LIVE_WALL_PATH_PATTERN = /^\/(?:embed\/)?tournaments\/live\/(?:soop|youtube)$/;

const appendReturnToLiveHref = (href: string | null, returnPath: string | null) => {
  if (!href || !returnPath) return href;
  try {
    const url = new URL(href, "https://billiardtoday.com");
    if (!LIVE_WALL_PATH_PATTERN.test(url.pathname)) {
      return href;
    }
    url.searchParams.set("returnTo", returnPath);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return href;
  }
};

const formatParticipantStatus = (value: unknown) => {
  const normalized = String(value || "").trim();
  if (!normalized) return "Registered";
  return normalized
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const normalizeDateOnly = (value: unknown) => {
  const normalized = String(value || "").trim();
  if (!normalized) return null;
  const isoMatch = normalized.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return isoMatch ? isoMatch[1] + "-" + isoMatch[2] + "-" + isoMatch[3] : null;
};

const parseDateOnlyParts = (value: string | null | undefined) => {
  const normalized = normalizeDateOnly(value);
  if (!normalized) return null;
  const [year, month, day] = normalized.split("-").map((part) => Number(part));
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
};

const formatAgeYearsMonths = (
  birthDate: string | null | undefined,
  referenceDate: string | null | undefined,
) => {
  const birth = parseDateOnlyParts(birthDate);
  const reference = parseDateOnlyParts(referenceDate);
  if (!birth || !reference) return null;

  let years = reference.year - birth.year;
  let months = reference.month - birth.month;
  if (reference.day < birth.day) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return null;
  return `${years}Y-${months}M`;
};

type InningDetailEntry = {
  inning: number;
  player1?: { pt: number; tot: number };
  player2?: { pt: number; tot: number };
};

type SessionSnapshot = {
  innings: number;
  player1Points: number;
  player2Points: number;
};

const deriveSecondHighRunFromInnings = (
  entries: InningDetailEntry[] | undefined,
  side: "A" | "B",
) => {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const runs = entries
    .map((entry) =>
      side === "A" ? entry.player1?.pt ?? null : entry.player2?.pt ?? null,
    )
    .filter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value) && value > 0,
    )
    .sort((a, b) => b - a);

  if (runs.length >= 2) return runs[1];
  return runs.length === 1 ? 0 : null;
};

const resolveLiveHighRun2 = (
  session: EventLiveSession | null | undefined,
  side: "A" | "B",
  fallback: number | null,
) => {
  const explicit =
    side === "A" ? session?.state?.bestRun2A : session?.state?.bestRun2B;
  if (
    typeof explicit === "number" &&
    Number.isFinite(explicit) &&
    explicit > 0
  ) {
    return explicit;
  }

  const derived = deriveSecondHighRunFromInnings(
    session?.state?.inningsDetail,
    side,
  );
  if (typeof derived === "number" && Number.isFinite(derived)) {
    return derived;
  }

  return fallback;
};

const isPlaceholderPlayerName = (value?: string | null) => {
  const normalized = (value || "").trim().toLowerCase();
  return !normalized || normalized === "player 1" || normalized === "player 2";
};

const resolveTournamentPayloadPlayerName = (
  player:
    | {
        name?: string | null;
        full_name?: string | null;
        full_name_en?: string | null;
        fullName?: string | null;
        fullNameEn?: string | null;
      }
    | null
    | undefined,
  fallback?: string | null,
) => {
  const englishName =
    typeof player?.full_name_en === "string"
      ? player.full_name_en.trim()
      : typeof (player as any)?.fullNameEn === "string"
        ? (player as any).fullNameEn.trim()
        : "";
  if (englishName) return englishName;

  const nativeName =
    typeof (player as any)?.full_name === "string"
      ? (player as any).full_name.trim()
      : typeof (player as any)?.fullName === "string"
        ? (player as any).fullName.trim()
        : "";
  if (nativeName) return nativeName;

  const plainName = typeof player?.name === "string" ? player.name.trim() : "";
  if (plainName) return plainName;

  return typeof fallback === "string" && fallback.trim() ? fallback.trim() : null;
};

const resolveEventSessionPlayerName = (
  sessionObj: any,
  side: "A" | "B",
  fallback?: string | null,
) => {
  const stateName =
    side === "A" ? sessionObj?.state?.playerAName : sessionObj?.state?.playerBName;
  if (typeof stateName === "string" && stateName.trim()) return stateName.trim();

  const topLevelName =
    side === "A" ? sessionObj?.player1Name : sessionObj?.player2Name;
  if (typeof topLevelName === "string" && topLevelName.trim()) return topLevelName.trim();

  return typeof fallback === "string" && fallback.trim() ? fallback.trim() : null;
};

function PlayerWithFlag({
  name,
  country,
}: {
  name: string;
  country?: string | null;
}) {
  const flagSrc = getCountryFlagCdnUrl(country ?? null, 40);
  return (
    <span className="inline-flex items-center gap-2">
      {flagSrc ? (
        <img
          src={flagSrc}
          alt={country || "flag"}
          className="h-3.5 w-5 rounded-[2px] object-cover"
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      ) : null}
      <span>{name}</span>
    </span>
  );
}

function GroupTooltip({
  data,
  embedded,
  locale,
  tournamentContextSlug,
}: {
  data: GroupPopoverData;
  embedded: boolean;
  locale?: string;
  tournamentContextSlug?: string | null;
}) {
  const hasStandingActivity = (player: GroupStanding) =>
    player.record.wins > 0 ||
    player.record.draws > 0 ||
    player.record.losses > 0 ||
    player.totalMatchPoints > 0 ||
    player.totalPoints > 0 ||
    player.totalInnings > 0 ||
    (player.highRun ?? 0) > 0 ||
    (player.highRun2 ?? 0) > 0 ||
    (player.bestAverage ?? 0) > 0;
  const visibleStandings = data.standings.filter(hasStandingActivity);
  const hasStandings = visibleStandings.length > 0;
  return (
    <div className="absolute left-0 bottom-full z-30 -mb-1 w-full max-w-full rounded-2xl border border-slate-200 bg-white px-3 pb-2 pt-3 text-slate-900 shadow-[0_20px_60px_rgba(15,23,42,0.18)]">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="text-sm font-semibold">{data.title}</div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
          Live group view
        </div>
      </div>

      <div className="mb-3 overflow-hidden rounded-xl border border-slate-200">
        <table className="min-w-full text-[11px]">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="px-2 py-1.5 text-left font-semibold">Player</th>
              <th className="px-2 py-1.5 text-center font-semibold">Pts</th>
              <th className="px-2 py-1.5 text-center font-semibold">Inn</th>
              <th className="px-2 py-1.5 text-center font-semibold">Avg</th>
              <th className="px-2 py-1.5 text-center font-semibold">H.R</th>
              <th className="px-2 py-1.5 text-center font-semibold">H.R2</th>
            </tr>
          </thead>
          <tbody>
            {data.matches.map((match) => {
              const topPoints = Number(match.top.player.points ?? 0) || 0;
              const bottomPoints = Number(match.bottom.player.points ?? 0) || 0;
              const topRowClass =
                topPoints === bottomPoints
                  ? "border-t border-slate-200 bg-slate-50"
                  : topPoints > bottomPoints
                    ? "border-t border-slate-200 bg-emerald-50/80"
                    : "border-t border-slate-200 bg-rose-50/80";
              const bottomRowClass =
                topPoints === bottomPoints
                  ? "border-t border-slate-200 bg-slate-50"
                  : bottomPoints > topPoints
                    ? "border-t border-slate-200 bg-emerald-50/80"
                    : "border-t border-slate-200 bg-rose-50/80";

              return (
              <>
                <tr
                  key={`${match.key}-top`}
                  className={topRowClass}
                >
                  <td className="px-2 py-1.5 font-medium">
                    <Link
                      href={buildTournamentPlayerProfileHref(
                        embedded,
                        match.top.player.id,
                        match.top.player.name,
                        tournamentContextSlug,
                      )}
                      className="text-blue-600 hover:underline"
                    >
                      <PlayerWithFlag
                        name={match.top.player.name}
                        country={match.top.player.country}
                      />
                    </Link>
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {formatNumberValue(match.top.player.points)}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {formatNumberValue(match.top.player.innings)}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {formatAverage(
                      match.top.player.points,
                      match.top.player.innings,
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {formatNumberValue(match.top.player.highRun)}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {Number(match.top.player.highRun2) > 0
                      ? formatNumberValue(match.top.player.highRun2)
                      : "–"}
                  </td>
                </tr>
                <tr
                  key={`${match.key}-bottom`}
                  className={bottomRowClass}
                >
                  <td className="px-2 py-1.5 font-medium">
                    <Link
                      href={buildTournamentPlayerProfileHref(
                        embedded,
                        match.bottom.player.id,
                        match.bottom.player.name,
                        tournamentContextSlug,
                      )}
                      className="text-blue-600 hover:underline"
                    >
                      <PlayerWithFlag
                        name={match.bottom.player.name}
                        country={match.bottom.player.country}
                      />
                    </Link>
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {formatNumberValue(match.bottom.player.points)}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {formatNumberValue(match.bottom.player.innings)}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {formatAverage(
                      match.bottom.player.points,
                      match.bottom.player.innings,
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {formatNumberValue(match.bottom.player.highRun)}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {Number(match.bottom.player.highRun2) > 0
                      ? formatNumberValue(match.bottom.player.highRun2)
                      : "–"}
                  </td>
                </tr>
              </>
              );
            })}
          </tbody>
        </table>
      </div>

      {hasStandings ? (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="min-w-full text-[11px]">
            <thead className="bg-emerald-700 text-white">
              <tr>
                <th className="px-2 py-1.5 text-left font-semibold">Player</th>
                <th className="px-2 py-1.5 text-center font-semibold">Pos</th>
                <th className="px-2 py-1.5 text-center font-semibold">Pts</th>
                <th className="px-2 py-1.5 text-center font-semibold">Inn</th>
                <th className="px-2 py-1.5 text-center font-semibold">Avg</th>
                <th className="px-2 py-1.5 text-center font-semibold">H.R</th>
              </tr>
            </thead>
            <tbody>
              {visibleStandings.map((player) => (
                <tr
                  key={player.key}
                  className="border-t border-slate-200 bg-white text-slate-700"
                >
                  <td className="px-2 py-1.5 font-medium">
                    {player.playerId ? (
                      <Link
                        href={buildTournamentPlayerProfileHref(
                          embedded,
                          player.playerId,
                          player.playerName,
                          tournamentContextSlug,
                        )}
                        className="text-blue-600 hover:underline"
                      >
                        <PlayerWithFlag
                          name={player.playerName}
                          country={player.playerCountry}
                        />
                      </Link>
                    ) : (
                      <PlayerWithFlag
                        name={player.playerName}
                        country={player.playerCountry}
                      />
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-center font-semibold">
                    {player.place}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {hasStandingActivity(player)
                      ? formatNumberValue(player.totalPoints)
                      : "-"}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {hasStandingActivity(player)
                      ? formatNumberValue(player.totalInnings)
                      : "-"}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {hasStandingActivity(player)
                      ? formatAverage(player.totalPoints, player.totalInnings)
                      : "-"}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    {hasStandingActivity(player)
                      ? formatNumberValue(player.highRun)
                      : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

const WS_TOKEN = process.env.NEXT_PUBLIC_WS_TOKEN || "BT_WS_RELAY_TOKEN_2025";
const LIVE_SCORE_DELAY_EVENT = "LIVE_SYNC_DELAY_UPDATED";
const LIVE_SCORE_DELAY_MAX_SECONDS = 180;
const LIVE_SCORE_DELAY_HISTORY_MS = (LIVE_SCORE_DELAY_MAX_SECONDS + 15) * 1000;

function tournamentLiveScoreDelayStorageKey(eventId: string | number | null | undefined) {
  return `scoreboard.tournament.live.delay.${eventId ?? "global"}`;
}

type DelayedEventLiveSessionEntry = {
  at: number;
  session: EventLiveSession;
};

function getEventLiveSessionKey(session: EventLiveSession) {
  return String(
    session.screenIdentifier ||
      session.screenId ||
      session.sessionId ||
      session.documentId ||
      session.id ||
      "",
  );
}

function cloneEventLiveSession(session: EventLiveSession): EventLiveSession {
  return {
    ...session,
    liveVideos: session.liveVideos ? [...session.liveVideos] : session.liveVideos,
    state: {
      ...session.state,
      liveVideos: session.state?.liveVideos ? [...session.state.liveVideos] : session.state?.liveVideos,
      inningsDetail: session.state?.inningsDetail ? [...session.state.inningsDetail] : session.state?.inningsDetail,
    },
  };
}

function mergeDelayedEventLiveSession(
  current: EventLiveSession,
  delayed: EventLiveSession,
): EventLiveSession {
  return {
    ...current,
    updatedAt: delayed.updatedAt ?? current.updatedAt,
    liveVideos: current.liveVideos ?? delayed.liveVideos,
    state: {
      ...current.state,
      ...delayed.state,
      liveVideos: current.state?.liveVideos ?? delayed.state?.liveVideos,
      tournamentName: current.state?.tournamentName ?? delayed.state?.tournamentName,
      stageName: current.state?.stageName ?? delayed.state?.stageName,
      groupName: current.state?.groupName ?? delayed.state?.groupName,
      tableName: current.state?.tableName ?? delayed.state?.tableName,
    },
  };
}
const EVENT_FALLBACK_POLL_MS = 60000;
const LIVE_SESSIONS_FALLBACK_POLL_MS = 10000;

const withEntityField = (
  entity: unknown,
  field: string,
  value: unknown,
) => {
  if (!entity || typeof entity !== "object") return entity;
  const record = entity as Record<string, unknown>;
  if (
    typeof record.attributes === "object" &&
    record.attributes !== null &&
    !Array.isArray(record.attributes)
  ) {
    return {
      ...record,
      attributes: {
        ...(record.attributes as Record<string, unknown>),
        [field]: value,
      },
    };
  }
  return {
    ...record,
    [field]: value,
  };
};

const normalizeNameForMatch = (value: string | null | undefined) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const buildNameFragments = (value: string | null | undefined) =>
  normalizeNameForMatch(value)
    .split(" ")
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);

const buildPairKey = (
  left: string | null | undefined,
  right: string | null | undefined,
) => {
  const a = String(left || "").trim();
  const b = String(right || "").trim();
  if (!a || !b) return null;
  return [a, b].sort().join("::");
};

const buildSessionPairKeys = (session: EventLiveSession) => {
  const keys = new Set<string>();

  const documentPairKey = buildPairKey(
    session.player1DocumentId,
    session.player2DocumentId,
  );
  if (documentPairKey) keys.add(`doc:${documentPairKey}`);

  const namePairKey = buildPairKey(
    normalizeNameForMatch(session.state?.playerAName ?? session.player1Name ?? null),
    normalizeNameForMatch(session.state?.playerBName ?? session.player2Name ?? null),
  );
  if (namePairKey) keys.add(`name:${namePairKey}`);

  return keys;
};

const normalizeTableNameKey = (value: string | null | undefined) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

const formatTableLabel = (value: string) => {
  const label = value.replace(/\s+/g, " ").trim();
  if (!label) return null;
  return /^\d+$/.test(label) ? `Table ${label}` : label;
};

/**
 * Το τραπέζι του live ματς. Σειρά προτεραιότητας:
 * 1. το `tableNumber` της συνεδρίας (σπάνια συμπληρωμένο),
 * 2. το πρόγραμμα: το slot που είναι δεμένο με το ίδιο ζευγάρι στην ίδια φάση,
 * 3. το `screenIdentifier` (`...-S1-...`) — τελευταία λύση, γιατί το `-S1-`
 *    δείχνει σετ οθονών και δύο διαφορετικά τραπέζια μπορεί να βγουν ίδια.
 */
const resolveLiveSessionTableLabel = (
  session: EventLiveSession,
  timetableSlots?: NormalizedTimetableSlot[],
) => {
  const explicitTable = String(session.tableNumber ?? "").replace(/\s+/g, " ").trim();
  if (explicitTable) {
    return /^\d+$/.test(explicitTable) ? `Table ${explicitTable}` : explicitTable;
  }

  const player1 = normalizeTableNameKey(session.player1Name);
  const player2 = normalizeTableNameKey(session.player2Name);
  if (player1 && player2 && Array.isArray(timetableSlots) && timetableSlots.length > 0) {
    const slot = timetableSlots.find((candidate) => {
      const left = normalizeTableNameKey(candidate.matchPlayer1Name);
      const right = normalizeTableNameKey(candidate.matchPlayer2Name);
      if (!left || !right || !candidate.tableLabel) return false;
      const samePair =
        (left === player1 && right === player2) || (left === player2 && right === player1);
      if (!samePair) return false;
      return (
        !session.eventStageId ||
        !candidate.stageDocumentId ||
        candidate.stageDocumentId === session.eventStageId
      );
    });
    const slotLabel = slot?.tableLabel ? formatTableLabel(slot.tableLabel) : null;
    if (slotLabel) return slotLabel;
  }

  const screenIdentifier = String(session.screenIdentifier ?? session.screenId ?? "").trim();
  const screenToken = screenIdentifier.match(/-S(\d+)-/i)?.[1] ?? null;
  return screenToken ? `Table ${screenToken}` : null;
};

const toGroupLetter = (value: number | null | undefined): string | null => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 1) return null;
  let current = Math.floor(value);
  let label = "";
  while (current > 0) {
    current -= 1;
    label = String.fromCharCode(65 + (current % 26)) + label;
    current = Math.floor(current / 26);
  }
  return label || null;
};

const resolveGroupLabelMode = (
  timetableConfig: Record<string, unknown> | null | undefined,
): GroupLabelMode => {
  return timetableConfig?.groupLabelMode === "numbers" ? "numbers" : "letters";
};

const formatGroupDisplayLabel = (
  value: number | null | undefined,
  mode: GroupLabelMode,
) => {
  const suffix =
    mode === "letters"
      ? (toGroupLetter(value) ?? "?")
      : (typeof value === "number" && Number.isFinite(value) ? String(value) : "?");
  return `Group ${suffix}`;
};

const hasAnyStageMatchPlayer = (stage: NormalizedEventStage | null | undefined) =>
  Boolean(
    stage?.groups.some((match) =>
      [
        match.player1?.name,
        match.player1?.nativeName,
        match.player2?.name,
        match.player2?.nativeName,
      ].some((value) => typeof value === "string" && value.trim().length > 0),
    ),
  );

const createGroupPopoverData = (
  stage: NormalizedEventStage,
  group: StageMatchGroup,
  sessions?: EventLiveSession | EventLiveSession[] | null,
): GroupPopoverData | null => {
  const liveSessions = Array.isArray(sessions)
    ? sessions.filter(Boolean)
    : sessions
      ? [sessions]
      : [];
  const liveSessionByPairKey = new Map<string, EventLiveSession>();

  liveSessions.forEach((session) => {
    const pairKey = buildPairKey(
      normalizeNameForMatch(
        session?.state?.playerAName ?? session?.player1Name ?? null,
      ),
      normalizeNameForMatch(
        session?.state?.playerBName ?? session?.player2Name ?? null,
      ),
    );
    if (pairKey && !liveSessionByPairKey.has(pairKey)) {
      liveSessionByPairKey.set(pairKey, session);
    }
  });

  const resolveMatchPairKey = (match: StageMatchGroup["matches"][number]) =>
    buildPairKey(
      normalizeNameForMatch(match.top.player.name || match.top.player.nativeName),
      normalizeNameForMatch(
        match.bottom.player.name || match.bottom.player.nativeName,
      ),
    );

  const deriveProvisionalLiveMatch = (
    match: StageMatchGroup["matches"][number],
  ): StageMatchGroup["matches"][number] => {
    const topMatchPoints = match.top.player.matchPoints ?? 0;
    const bottomMatchPoints = match.bottom.player.matchPoints ?? 0;
    const hasPersistedMatchPoints = topMatchPoints > 0 || bottomMatchPoints > 0;
    if (hasPersistedMatchPoints || !hasPlayedStageMatch(match)) {
      return match;
    }

    const topPoints = match.top.player.points ?? 0;
    const bottomPoints = match.bottom.player.points ?? 0;
    const provisionalTopMatchPoints =
      topPoints > bottomPoints ? 2 : topPoints < bottomPoints ? 0 : 1;
    const provisionalBottomMatchPoints =
      bottomPoints > topPoints ? 2 : bottomPoints < topPoints ? 0 : 1;

    return {
      ...match,
      top: {
        ...match.top,
        outcome:
          provisionalTopMatchPoints > provisionalBottomMatchPoints
            ? "W"
            : provisionalTopMatchPoints < provisionalBottomMatchPoints
              ? "L"
              : "D",
        player: {
          ...match.top.player,
          matchPoints: provisionalTopMatchPoints,
        },
      },
      bottom: {
        ...match.bottom,
        outcome:
          provisionalBottomMatchPoints > provisionalTopMatchPoints
            ? "W"
            : provisionalBottomMatchPoints < provisionalTopMatchPoints
              ? "L"
              : "D",
        player: {
          ...match.bottom.player,
          matchPoints: provisionalBottomMatchPoints,
        },
      },
    };
  };

  const patchedMatches = group.matches.map((match) => {
    const matchPairKey = resolveMatchPairKey(match);
    const liveSession = matchPairKey
      ? liveSessionByPairKey.get(matchPairKey) ?? null
      : null;
    if (!liveSession) return match;

    return {
      ...match,
      top: {
        ...match.top,
        player: {
          ...match.top.player,
          points:
            typeof liveSession.state?.scoreA === "number"
              ? liveSession.state.scoreA
              : match.top.player.points,
          innings:
            typeof liveSession.state?.inningsA === "number"
              ? liveSession.state.inningsA
              : match.top.player.innings,
          highRun:
            typeof liveSession.state?.bestRunA === "number"
              ? liveSession.state.bestRunA
              : match.top.player.highRun,
          highRun2: resolveLiveHighRun2(
            liveSession,
            "A",
            match.top.player.highRun2,
          ),
        },
      },
      bottom: {
        ...match.bottom,
        player: {
          ...match.bottom.player,
          points:
            typeof liveSession.state?.scoreB === "number"
              ? liveSession.state.scoreB
              : match.bottom.player.points,
          innings:
            typeof liveSession.state?.inningsB === "number"
              ? liveSession.state.inningsB
              : match.bottom.player.innings,
          highRun:
            typeof liveSession.state?.bestRunB === "number"
              ? liveSession.state.bestRunB
              : match.bottom.player.highRun,
          highRun2: resolveLiveHighRun2(
            liveSession,
            "B",
            match.bottom.player.highRun2,
          ),
        },
      },
    };
  });

  const relevantMatches = patchedMatches.filter((match) => {
    const matchPairKey = resolveMatchPairKey(match);
    return (
      hasPlayedStageMatch(match) ||
      (typeof matchPairKey === "string" && liveSessionByPairKey.has(matchPairKey))
    );
  });
  const standings = buildGroupStandings(
    patchedMatches.map(deriveProvisionalLiveMatch),
  );
  if (relevantMatches.length === 0 && standings.length === 0) return null;
  return {
    title: formatGroupDisplayLabel(
      group.number,
      resolveGroupLabelMode(stage.timetableConfig ?? null),
    ),
    standings,
    matches: relevantMatches,
  };
};

const mergeLiveSessions = (
  primary: EventLiveSession[],
  secondary: EventLiveSession[],
  options?: { sessionStrict?: boolean },
) => {
  const preferText = (
    nextValue: string | null | undefined,
    fallbackValue: string | null | undefined,
  ): string | null | undefined => {
    if (typeof nextValue === "string" && nextValue.trim()) return nextValue;
    if (typeof fallbackValue === "string" && fallbackValue.trim()) return fallbackValue;
    return nextValue ?? fallbackValue;
  };
  const merged = new Map<string, EventLiveSession>();
  for (const session of [...secondary, ...primary]) {
    const key =
      session.screenIdentifier ||
      session.screenId ||
      session.documentId ||
      session.sessionId ||
      session.id;
    if (!key) continue;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, session);
      continue;
    }
    /*
     * Εικονικές οθόνες του desk (DESK-…): μία οθόνη = ένας αγώνας κάθε φορά.
     * Το relay ξαναστέλνει το τελευταίο μήνυμα της οθόνης, που μπορεί να ανήκει
     * σε ΣΒΗΣΜΕΝΗ session του προηγούμενου αγώνα — και ζωγράφιζε το σκορ του
     * πάνω στον νέο. Όταν τα sessionIds διαφέρουν, κερδίζει το API.
     */
    if (options?.sessionStrict && /^DESK-/i.test(String(key))) {
      const existingId = String(existing.sessionId ?? existing.documentId ?? "").trim();
      const incomingId = String(session.sessionId ?? session.documentId ?? "").trim();
      if (existingId && incomingId && existingId !== incomingId) continue;
    }
    const existingIsRunning =
      Boolean(existing.state?.isRunning) ||
      existing.sessionStatus === "in_progress";
    const nextIsRunning =
      Boolean(session.state?.isRunning) ||
      session.sessionStatus === "in_progress";
    const preserveRunningState = existingIsRunning && !nextIsRunning;
    const nextPlayerAName =
      session.state?.playerAName ?? session.player1Name ?? null;
    const nextPlayerBName =
      session.state?.playerBName ?? session.player2Name ?? null;
    const existingPlayerAName =
      existing.state?.playerAName ?? existing.player1Name ?? null;
    const existingPlayerBName =
      existing.state?.playerBName ?? existing.player2Name ?? null;
    /*
     * Εικονική οθόνη desk: το WS κουβαλά και τη σειρά μετά το Swap. Αν κρατούσαμε
     * τα ονόματα του API (σταθερή σειρά πλευρών), το σκορ/σερί θα πήγαινε στον
     * άλλο παίκτη — «το swap δεν μεταφέρει πόντους και run».
     */
    const deskScreenKey = /^DESK-/i.test(String(key));
    const authoritativePlayerAName = deskScreenKey
      ? preferText(
          session.state?.playerAName ?? session.player1Name,
          existing.state?.playerAName ?? existing.player1Name,
        )
      : preferText(
          existing.state?.playerAName ?? existing.player1Name,
          session.state?.playerAName ?? session.player1Name,
        );
    const authoritativePlayerBName = deskScreenKey
      ? preferText(
          session.state?.playerBName ?? session.player2Name,
          existing.state?.playerBName ?? existing.player2Name,
        )
      : preferText(
          existing.state?.playerBName ?? existing.player2Name,
          session.state?.playerBName ?? session.player2Name,
        );
    const authoritativePlayerACountry = preferText(
      existing.state?.playerACountry,
      session.state?.playerACountry,
    );
    const authoritativePlayerBCountry = preferText(
      existing.state?.playerBCountry,
      session.state?.playerBCountry,
    );
    const authoritativePlayerAPhotoUrl = preferText(
      existing.state?.playerAPhotoUrl,
      session.state?.playerAPhotoUrl,
    );
    const authoritativePlayerAPhotoMainUrl = preferText(
      existing.state?.playerAPhotoMainUrl,
      session.state?.playerAPhotoMainUrl,
    );
    const authoritativePlayerBPhotoUrl = preferText(
      existing.state?.playerBPhotoUrl,
      session.state?.playerBPhotoUrl,
    );
    const authoritativePlayerBPhotoMainUrl = preferText(
      existing.state?.playerBPhotoMainUrl,
      session.state?.playerBPhotoMainUrl,
    );
    /*
     * Πρόοδος = ό,τι μόνο μεγαλώνει όσο παίζεται ο αγώνας. Το μήνυμα του desk
     * (WS) φτάνει ακαριαία, το API κάθε λίγα δευτερόλεπτα — αλλά αν το WS
     * «πάγωσε» σε παλιότερη εικόνα (ο χειριστής σταμάτησε να γράφει σε αυτό το
     * τραπέζι, ή έκλεισε το LIVE), η κάρτα έδειχνε για πάντα το παλιό σκορ
     * (π.χ. 2-0 ενώ η βάση είχε 3-2). Κανόνας:
     *   - το WS κερδίζει ΜΟΝΟ όταν δείχνει ότι γράφεται κάτι τώρα (liveRun > 0),
     *   - αλλιώς κερδίζει όποιος έχει μεγαλύτερη πρόοδο,
     *   - σε ισοπαλία μένει το WS (άμεση ενημέρωση, χωρίς καθυστέρηση).
     */
    const progressOf = (item: EventLiveSession) =>
      (Number(item.state?.inningsCount ?? item.state?.inningsA ?? 0) || 0) * 1000 +
      (Number(item.state?.scoreA ?? 0) || 0) +
      (Number(item.state?.scoreB ?? 0) || 0);
    const wsIsTyping =
      (Number(session.state?.liveRunA ?? 0) || 0) > 0 ||
      (Number(session.state?.liveRunB ?? 0) || 0) > 0;
    /*
     * Εικονική οθόνη desk: η σειρά των παικτών αλλάζει με το Swap, άρα το API
     * (που κρατά σταθερή τη σειρά των πλευρών του αγώνα) δεν μπορεί να κρίνει
     * «ποιος είναι μπροστά» — κερδίζει πάντα το ζωντανό μήνυμα, αλλιώς στεκιές
     * και σκορ έμεναν στον παίκτη που ήταν πρώτος πριν το swap.
     */
    const apiIsAhead =
      !/^DESK-/i.test(String(key)) &&
      !wsIsTyping &&
      progressOf(existing) > progressOf(session);
    /*
     * `run`/`liveRun` ΔΕΝ παίρνονται από το API: είναι η κατάσταση του σερί
     * που γράφεται ΕΚΕΙΝΗ τη στιγμή στο desk και τη στέλνει το WS. Στη βάση
     * μένει ό,τι πρόλαβε το τελευταίο POST, οπότε διαβάζοντάς το από εκεί η
     * κάρτα έδειχνε σερί που δεν έγραφε κανείς (ή το έχανε μόλις το API
     * ερχόταν «μπροστά»). Το σερί το κρατάει πάντα το τελευταίο μήνυμα.
     */
    const authoritativeNumbers = apiIsAhead
      ? {
          scoreA: existing.state?.scoreA,
          scoreB: existing.state?.scoreB,
          inningsA: existing.state?.inningsA,
          inningsB: existing.state?.inningsB,
          inningsCount: existing.state?.inningsCount,
          bestRunA: existing.state?.bestRunA,
          bestRunB: existing.state?.bestRunB,
          bestRun2A: existing.state?.bestRun2A,
          bestRun2B: existing.state?.bestRun2B,
        }
      : {};
    merged.set(key, {
      ...existing,
      ...session,
      player1DocumentId:
        preferText(existing.player1DocumentId, session.player1DocumentId) ?? null,
      player2DocumentId:
        preferText(existing.player2DocumentId, session.player2DocumentId) ?? null,
      player1Name: authoritativePlayerAName ?? null,
      player2Name: authoritativePlayerBName ?? null,
      liveVideos: normalizeLiveVideoEntries(
        session.liveVideos ?? session.state?.liveVideos ?? existing.liveVideos ?? existing.state?.liveVideos,
      ),
      sessionStatus: preserveRunningState
        ? existing.sessionStatus
        : session.sessionStatus,
      state: {
        ...existing.state,
        ...session.state,
        ...authoritativeNumbers,
        liveVideos: normalizeLiveVideoEntries(
          session.state?.liveVideos ?? session.liveVideos ?? existing.state?.liveVideos ?? existing.liveVideos,
        ),
        playerAPhotoUrl: preferText(
          authoritativePlayerAPhotoUrl,
          shouldReusePlayerPhoto(nextPlayerAName, existingPlayerAName)
            ? session.state?.playerAPhotoUrl
            : null,
        ),
        playerAPhotoMainUrl: preferText(
          authoritativePlayerAPhotoMainUrl,
          shouldReusePlayerPhoto(nextPlayerAName, existingPlayerAName)
            ? session.state?.playerAPhotoMainUrl
            : null,
        ),
        playerBPhotoUrl: preferText(
          authoritativePlayerBPhotoUrl,
          shouldReusePlayerPhoto(nextPlayerBName, existingPlayerBName)
            ? session.state?.playerBPhotoUrl
            : null,
        ),
        playerBPhotoMainUrl: preferText(
          authoritativePlayerBPhotoMainUrl,
          shouldReusePlayerPhoto(nextPlayerBName, existingPlayerBName)
            ? session.state?.playerBPhotoMainUrl
            : null,
        ),
        playerAName: authoritativePlayerAName ?? session.state?.playerAName,
        playerBName: authoritativePlayerBName ?? session.state?.playerBName,
        playerACountry: authoritativePlayerACountry ?? session.state?.playerACountry,
        playerBCountry: authoritativePlayerBCountry ?? session.state?.playerBCountry,
        isRunning: preserveRunningState
          ? existing.state?.isRunning
          : session.state?.isRunning,
      },
    });
  }
  return Array.from(merged.values());
};

const resolvePreferredPhotoValue = (
  ...values: Array<string | null | undefined>
): string | null => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return normalizeMediaUrl(value.trim()) ?? value.trim();
    }
  }
  return null;
};

const shouldReusePlayerPhoto = (
  nextName: string | null | undefined,
  previousName: string | null | undefined,
) => {
  const next = normalizeNameForMatch(nextName);
  const prev = normalizeNameForMatch(previousName);
  if (!next || !prev) return true;
  return next === prev;
};

function buildInningsDetailFromSnapshots(snapshots: SessionSnapshot[]): InningDetailEntry[] {
  if (!Array.isArray(snapshots) || snapshots.length < 2) return [];
  const map = new Map<number, InningDetailEntry>();
  for (let i = 1; i < snapshots.length; i++) {
    const prev = snapshots[i - 1];
    const curr = snapshots[i];
    const inning = Math.max(
      1,
      Number.isFinite(curr.innings) && curr.innings ? curr.innings : i,
    );
    const deltaP1 = Math.max(0, (curr.player1Points ?? 0) - (prev.player1Points ?? 0));
    const deltaP2 = Math.max(0, (curr.player2Points ?? 0) - (prev.player2Points ?? 0));
    const inningChanged = (curr.innings ?? 0) !== (prev.innings ?? 0);
    const scoreChanged = deltaP1 > 0 || deltaP2 > 0;
    if (!inningChanged && !scoreChanged) continue;
    if (!map.has(inning)) map.set(inning, { inning });
    const entry = map.get(inning)!;
    const prevP1 = Number(entry.player1?.pt ?? 0);
    const prevP2 = Number(entry.player2?.pt ?? 0);
    entry.player1 = {
      pt: prevP1 + deltaP1,
      tot: Math.max(0, curr.player1Points ?? 0),
    };
    entry.player2 = {
      pt: prevP2 + deltaP2,
      tot: Math.max(0, curr.player2Points ?? 0),
    };
  }
  return Array.from(map.values())
    .filter((entry) => (entry.player1?.tot ?? 0) > 0 || (entry.player2?.tot ?? 0) > 0)
    .sort((a, b) => a.inning - b.inning);
}

type TournamentLiveScreensResponse = {
  success: boolean;
  data: Array<{
    tournamentId: string;
    tournamentTitle: string;
    liveScreens: TournamentLiveScreen[];
  }>;
  error?: string;
};

const formatDate = (value: string | null, locale?: string) =>
  formatTournamentDate(value, locale ?? "en-US");

const formatDateRange = (
  start: string | null,
  end: string | null,
  locale?: string,
) => buildTournamentDateRangeLabel(start, end, locale ?? "en-US");

const normalizeDateKey = (value: string | null | undefined) => {
  if (!value) return null;
  const dateOnly = value.match(/^(\d{4}-\d{2}-\d{2})/)?.[1];
  if (dateOnly) return dateOnly;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return [
    parsed.getFullYear(),
    String(parsed.getMonth() + 1).padStart(2, "0"),
    String(parsed.getDate()).padStart(2, "0"),
  ].join("-");
};

const getTodayDateKey = () => {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
};

const isDateKeyWithinRange = (
  dateKey: string,
  start: string | null | undefined,
  end: string | null | undefined,
) => {
  const startKey = normalizeDateKey(start);
  const endKey = normalizeDateKey(end);
  if (startKey && dateKey < startKey) return false;
  if (endKey && dateKey > endKey) return false;
  return Boolean(startKey || endKey);
};

const findStageForToday = <
  T extends { documentId: string | null | undefined; startDate?: string | null; endDate?: string | null },
>(
  stages: T[],
) => {
  const todayKey = getTodayDateKey();
  return stages.find((stage) =>
    isDateKeyWithinRange(todayKey, stage.startDate, stage.endDate),
  );
};

const formatGmtOffsetLabel = (offsetMinutes: number) => {
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absolute = Math.abs(offsetMinutes);
  const hours = Math.floor(absolute / 60);
  const minutes = absolute % 60;
  return `GMT${sign}${String(hours).padStart(2, "0")}${
    minutes > 0 ? `:${String(minutes).padStart(2, "0")}` : ""
  }`;
};

const sortTableLabel = (value: string) => value.trim().toLowerCase();
const normalizeLookupText = (value: string | null | undefined) =>
  (value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const getTimetablePhaseKey = (slot: NormalizedTimetableSlot) => {
  if (slot.stageDocumentId) return `stage:${slot.stageDocumentId}`;
  const labelKey = normalizeLookupText(slot.customStageLabel || slot.stageTitle || "other");
  return `label:${labelKey || "other"}`;
};

const getTimetablePhaseLabel = (slot: NormalizedTimetableSlot) =>
  slot.stageTitle || slot.customStageLabel || "Other";

type TimezoneSelection =
  | { kind: "offset"; offsetMinutes: number }
  | { kind: "zone"; zoneName: string };

const publicTimezoneStorageKey = (eventId: string | number | null | undefined) =>
  `bt-public-timezone-offset-minutes.${eventId ?? "global"}`;
/**
 * ΡΟΛΟΪ ΔΙΟΡΓΑΝΩΤΗ. Η γραμμή του προγράμματος κουβαλά `date`+`time` όπως τα δήλωσε το φύλλο
 * («Σάββατο 16:00») — αυτό δείχνουμε. Αλλιώς το `date_time` (στιγμιότυπο με ρητό +03:00)
 * περνούσε από ζώνη με θερινή/χειμερινή ώρα και τον Νοέμβριο (Ελλάδα +02:00) έβγαινε 15:00.
 */
const NAIVE_WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/;

const declaredWallClock = (
  date: string | null | undefined,
  time: string | null | undefined,
): { date: string; time: string } | null => {
  const iso = String(date ?? "").trim().slice(0, 10);
  const hhmm = String(time ?? "").trim().slice(0, 5);
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!day || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  return { date: `${day[3]}/${day[2]}/${day[1]}`, time: hhmm };
};

const formatDateTimeWithOffset = (
  dateTime: string | null,
  offsetMinutes: number | null,
  timeZoneName?: string | null,
) => {
  if (!dateTime) return null;
  // Ρολόι διοργανωτή («2026-11-14T16:00», χωρίς ζώνη): δεν μετατοπίζεται.
  const wall = NAIVE_WALL_CLOCK.exec(dateTime.trim());
  if (wall) return { date: `${wall[3]}/${wall[2]}/${wall[1]}`, time: `${wall[4]}:${wall[5]}` };
  const parsed = new Date(dateTime);
  if (Number.isNaN(parsed.getTime())) return null;
  if (timeZoneName) {
    // DST-aware rendering: Intl resolves the zone offset per date, so matches
    // around a summer/winter clock change are displayed correctly on both sides.
    const parts = new Intl.DateTimeFormat("el-GR", {
      timeZone: timeZoneName,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(parsed);
    const part = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "";
    return {
      date: `${part("day")}/${part("month")}/${part("year")}`,
      time: `${part("hour")}:${part("minute")}`,
    };
  }
  if (offsetMinutes === null) return null;
  const shifted = new Date(parsed.getTime() + offsetMinutes * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const hours = String(shifted.getUTCHours()).padStart(2, "0");
  const minutes = String(shifted.getUTCMinutes()).padStart(2, "0");
  return {
    date: `${day}/${month}/${year}`,
    time: `${hours}:${minutes}`,
  };
};

const highlightText = (value: string, query: string) => {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return value;
  const escaped = trimmedQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matcher = new RegExp(`(${escaped})`, "ig");
  const parts = value.split(matcher);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark
            key={`${part}-${index}`}
            className="rounded bg-yellow-200 px-0.5 text-current"
          >
            {part}
          </mark>
        ) : (
          <span key={`${part}-${index}`}>{part}</span>
        ),
      )}
    </>
  );
};

const getMetadataString = (
  metadata: Record<string, unknown> | null | undefined,
  key: string,
) =>
  typeof metadata?.[key] === "string" ? String(metadata[key]).trim() : "";

const getMetadataNumber = (
  metadata: Record<string, unknown> | null | undefined,
  key: string,
) => {
  const value = metadata?.[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const formatRoundNodeLabel = (
  roundCode: string,
  roundIndex: number | null,
) => {
  const normalized = roundCode.trim().toUpperCase();
  if (!normalized) return null;
  if (normalized === "F" || normalized === "FINAL") return "FINAL";
  if (roundIndex === null || !Number.isFinite(roundIndex)) return normalized;
  return `${normalized}${roundIndex}`;
};

const inferLegacyRoundNodeLabel = (matchNumber: number | null) => {
  if (matchNumber === null || !Number.isFinite(matchNumber)) return null;
  if (matchNumber === 57) return "FINAL";
  if (matchNumber >= 55 && matchNumber <= 56) return `SF${matchNumber - 54}`;
  if (matchNumber >= 51 && matchNumber <= 54) return `QF${matchNumber - 50}`;
  if (matchNumber >= 43 && matchNumber <= 50) return `L16-${matchNumber - 42}`;
  return null;
};

const buildOwnMatchNodeLabel = (
  matchNumber: number | null,
  metadata: Record<string, unknown> | null | undefined,
) => {
  const roundCode = getMetadataString(metadata, "roundCode");
  const roundIndex = getMetadataNumber(metadata, "roundIndex");
  return (
    formatRoundNodeLabel(roundCode, roundIndex) ||
    inferLegacyRoundNodeLabel(matchNumber)
  );
};

const buildPlaceholderSideLabel = (
  metadata: Record<string, unknown> | null | undefined,
  side: "left" | "right",
  matchNodeLabelByNumber: Map<number, string>,
) => {
  const roleKey =
    side === "left" ? "placeholderLeftRole" : "placeholderRightRole";
  const matchKey =
    side === "left"
      ? "placeholderLeftMatchNumber"
      : "placeholderRightMatchNumber";
  const role = getMetadataString(metadata, roleKey);
  const matchNumber = getMetadataNumber(metadata, matchKey);
  if (!role || !Number.isFinite(matchNumber ?? NaN)) return null;
  const normalizedRole = role.toLowerCase();
  if (normalizedRole === "qual") return `QUAL ${matchNumber}`;
  const resolvedMatchNumber = Number(matchNumber);
  const sourceNodeLabel = matchNodeLabelByNumber.get(resolvedMatchNumber);
  if (
    sourceNodeLabel &&
    (sourceNodeLabel === "FINAL" || sourceNodeLabel.startsWith("QUAL "))
  ) {
    return sourceNodeLabel;
  }
  return `${normalizedRole === "loser" ? "Loser" : "Winner"} from Match ${resolvedMatchNumber}`;
};

const resolveMediaUrl = (url: string | null) => {
  return resolveConfiguredMediaUrl(url);
};

const buildTournamentPlayerProfileHref = (
  embedded: boolean,
  playerId: string | number | null | undefined,
  playerName: string,
  tournamentContextSlug?: string | null,
) =>
  `${embedded ? "/embed" : ""}/players/${String(playerId ?? "")}-${playerName.trim().replace(/\s+/g, "-")}${
    tournamentContextSlug
      ? `?tournament=${encodeURIComponent(tournamentContextSlug)}`
      : ""
  }`;

export function TournamentDetailPage({
  summary,
  embedded = false,
  initialEventData = null,
  initialSeriesData = null,
  preferredStageDocumentId = null,
  preferredGroupParam = null,
  preferredMatchParam = null,
  seoSection = null,
  stageChart = null,
  newsSection = null,
  relatedNewsCount = 0,
  initialPanel = "stages",
  panelBasePath = null,
}: Props) {
  /** Ετικέτες μενού στη γλώσσα της σελίδας (ελληνικό τουρνουά → «Πρόγραμμα» κ.λπ.). */
  const labels = usePageLabels();
  const hasInfoDescription =
    typeof summary.description === "string" && summary.description.trim().length > 0;
  /**
   * Το Info tab ανοίγει όταν υπάρχει ΟΤΙΔΗΠΟΤΕ να δείξει: περιγραφή, δομημένες
   * ενότητες (event_info) ή έστω χώρος για χάρτη. Χωρίς αυτό, ένα τουρνουά με
   * συμπληρωμένο event_info αλλά χωρίς description έκρυβε το εικονίδιο.
   */
  const hasInfoContent =
    hasInfoDescription ||
    (summary.eventInfo?.sections.length ?? 0) > 0 ||
    Boolean(
      summary.venueAddress?.trim() ||
        summary.venueName?.trim() ||
        summary.venueCity?.trim(),
    );

  const fullPageHref = buildTournamentHref(
    "",
    summary.title,
    summary.season,
    false,
  );
  const tournamentContextSlug = summary.title
    ? buildTournamentSlug("", summary.title, summary.season)
    : null;
  const showTournamentAds = tournamentContextSlug === TOURNAMENT_ADS_SLUG;
  const showFobAds = tournamentContextSlug === FOB_ADS_SLUG;
  const showMasterLeagueAds = tournamentContextSlug === MASTER_LEAGUE_ADS_SLUG;
  const externalLiveTablesHrefRaw =
    summary.externalLiveTablesHref ??
    buildExternalLiveTablesHref(summary.documentId, { table: 1 });
  // Μέσα στο πλαίσιο το «Live video» ανοίγει τη ΔΙΚΗ ΤΟΥ διαδρομή (/embed/...), αλλιώς
  // θα φόρτωνε τη δημόσια σελίδα με header/μενού/footer μέσα στο iframe. Και το
  // «Back to event» επιστρέφει στο /embed/tournaments/<slug>, δηλαδή μέσα στο πλαίσιο.
  const liveReturnPath = tournamentContextSlug
    ? embedded
      ? `/embed/tournaments/${tournamentContextSlug}`
      : `/tournaments/${tournamentContextSlug}`
    : null;
  const embeddedLiveTablesHrefRaw =
    embedded && externalLiveTablesHrefRaw
      ? externalLiveTablesHrefRaw.replace(/^\/tournaments\/live\//, "/embed/tournaments/live/")
      : externalLiveTablesHrefRaw;
  const externalLiveTablesHref = appendReturnToLiveHref(
    embeddedLiveTablesHrefRaw,
    liveReturnPath,
  );
  const [browserLocale, setBrowserLocale] = useState<string | null>(null);
  const [stageFromLocation, setStageFromLocation] = useState<string | null>(null);
  const stageCount = summary.stages.length;
  const tournamentTitle = buildTournamentTitle(summary);
  const scheduleLabel = formatDateRange(
    summary.startDate,
    summary.endDate,
    browserLocale ?? undefined,
  );
  const venueLabel = buildTournamentVenueLabel(summary);
  const locationLabel = buildTournamentLocationLabel(summary);
  // Το όνομα του χώρου ως σύνδεσμος προς τον χάρτη (Google Maps). Αν το venue
  // δεν έχει αποθηκευμένο link, φτιάχνεται από τη διεύθυνση/όνομα+πόλη+χώρα.
  const venueMapHref = useMemo(() => {
    const stored = summary.venueMapUrl?.trim();
    if (stored) return stored;
    const query =
      summary.venueAddress?.trim() ||
      [summary.venueName, summary.venueCity, summary.venueCountry]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(", ");
    if (!query) return null;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }, [summary.venueAddress, summary.venueCity, summary.venueCountry, summary.venueMapUrl, summary.venueName]);
  const rankingSeriesHref = summary.rankingSeriesSlug
    ? `${embedded ? "/embed" : ""}/rankings/${summary.rankingSeriesSlug}`
    : null;
  const tournamentsIndexHref = `${embedded ? "/embed" : ""}/tournaments`;
  const overviewParagraphs = useMemo(
    () => buildTournamentOverviewParagraphs(summary, browserLocale ?? "en-US"),
    [browserLocale, summary],
  );
  const overviewFacts = useMemo(
    () =>
      [
        { label: "Game type", value: summary.gameType || "Billiards", href: null as string | null },
        { label: "Dates", value: scheduleLabel || "To be announced", href: null as string | null },
        {
          label: "Venue",
          value: venueLabel || locationLabel || "To be announced",
          // Το όνομα του χώρου πάει στον χάρτη — ίδιο link με το «Open in Google Maps» του Info.
          href: venueLabel ? venueMapHref : null,
        },
        { label: "Series", value: summary.rankingSeriesTitle || "Independent event", href: null as string | null },
      ].filter((item) => item.value),
    [
      locationLabel,
      scheduleLabel,
      summary.gameType,
      summary.rankingSeriesTitle,
      venueLabel,
      venueMapHref,
    ],
  );
  const organizerLogoUrl = resolveMediaUrl(summary.organizerLogoUrl);
  const organizerName = summary.organizerName ?? null;
  // Το λογότυπο του διοργανωτή είναι σύνδεσμος προς την αρχική της ομοσπονδίας/συλλόγου
  // (όταν ξέρουμε ποιος διοργανώνει) — μία φορά ορίζεται, δύο φορές τυπώνεται.
  const organizerLogo = organizerLogoUrl ? (
    <Image
      src={organizerLogoUrl}
      alt={summary.organizerLogoName || summary.tournamentTitle || "Organizer logo"}
      width={320}
      height={320}
      className="block h-full max-h-[124px] w-full max-w-full object-contain sm:max-h-[140px]"
      unoptimized
    />
  ) : null;
  // KO bracket branding: organizer logo in the header band + a faint watermark
  // of the same logo behind the bracket (same look as the CEB print brackets).
  const bracketBranding = useMemo(
    () => ({
      logoUrl: organizerLogoUrl,
      logoName: summary.organizerLogoName,
      title: summary.title || summary.tournamentTitle || "",
      subtitle: [locationLabel, scheduleLabel].filter(Boolean).join(" · "),
    }),
    [
      locationLabel,
      organizerLogoUrl,
      scheduleLabel,
      summary.organizerLogoName,
      summary.title,
      summary.tournamentTitle,
    ],
  );
  const venueMetaParts = useMemo(() => {
    const uniquePush = (parts: string[], value: string) => {
      const normalizedValue = value.trim();
      if (!normalizedValue) {
        return;
      }

      const exists = parts.some(
        (candidate) =>
          candidate.localeCompare(normalizedValue, undefined, {
            sensitivity: "accent",
          }) === 0,
      );

      if (!exists) {
        parts.push(normalizedValue);
      }
    };

    const country = String(
      summary.venueCountry ?? summary.clubCountry ?? "",
    ).trim();
    const rawLocation = String(
      summary.venueCity ?? summary.clubCity ?? "",
    ).trim();
    const venueName = String(
      summary.venueName ?? summary.clubName ?? "",
    ).trim();

    let cityName = "";
    let districtName = "";

    if (rawLocation) {
      const countryPattern = country
        ? new RegExp(
            `\\b${country.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
            "gi",
          )
        : null;
      const locationWithoutCountry = (
        countryPattern ? rawLocation.replace(countryPattern, " ") : rawLocation
      )
        .replace(/\s+/g, " ")
        .trim();

      const segmentedLocationParts = locationWithoutCountry
        .split(/\s*[,/|]\s*/)
        .map((part) => part.trim())
        .filter(Boolean);

      if (segmentedLocationParts.length >= 2) {
        cityName = segmentedLocationParts[0] ?? "";
        districtName = segmentedLocationParts.slice(1).join(" ");
      } else if (locationWithoutCountry) {
        const athensMatch = locationWithoutCountry.match(
          /^(.*?)(?:\s+)?(Athens)$/i,
        );

        if (athensMatch) {
          cityName = athensMatch[2]?.trim() ?? "";
          districtName = athensMatch[1]?.trim() ?? "";
        } else {
          cityName = locationWithoutCountry;
        }
      }
    }

    const resolvedParts: string[] = [];
    uniquePush(resolvedParts, country);
    uniquePush(resolvedParts, cityName);
    uniquePush(resolvedParts, districtName);
    uniquePush(resolvedParts, venueName);

    return resolvedParts;
  }, [
    summary.clubCity,
    summary.clubCountry,
    summary.clubName,
    summary.venueCity,
    summary.venueCountry,
    summary.venueName,
  ]);
  const finalStageDocumentId =
    summary.stages.find((stage) => stage.isFinal)?.documentId ??
    summary.stages[summary.stages.length - 1]?.documentId ??
    null;
  const [activeView, setActiveView] = useState<"tournament" | "live">(
    "tournament",
  );
  const [tournamentPanelMode, setTournamentPanelMode] = useState<
    "stages" | "finals" | "gallery" | "timetable" | "participants" | "info" | "news"
  >(initialPanel);
  /**
   * Κρατά το URL συμβατό με την καρτέλα — από ΟΠΟΙΑΔΗΠΟΤΕ αλλαγή, όχι μόνο από το μενού.
   *
   * ΓΙΑΤΙ: το URL έχει μία διεύθυνση ανά καρτέλα (`/timetable` κ.λπ.), αλλά η αλλαγή
   * γίνεται στη σελίδα χωρίς φόρτωση. Όταν η καρτέλα άλλαζε από αλλού (π.χ. κλικ σε
   * φάση «PPQ»), το URL έμενε `/timetable`· μετά, το κλικ στο «Time Table» έδειχνε στη
   * διεύθυνση όπου νόμιζε ότι ήταν ήδη η σελίδα και δεν έκανε τίποτα.
   */
  useEffect(() => {
    if (!panelBasePath || typeof window === "undefined") return;
    if (activeView !== "tournament") return;
    const suffix: Record<typeof tournamentPanelMode, string> = {
      stages: "",
      timetable: "/timetable",
      finals: "/standings",
      gallery: "/gallery",
      participants: "/participants",
      info: "/info",
      news: "",
    };
    const nextPath = `${panelBasePath}${suffix[tournamentPanelMode]}`;
    if (window.location.pathname === nextPath) return;
    window.history.replaceState(null, "", `${nextPath}${window.location.search}`);
  }, [activeView, panelBasePath, tournamentPanelMode]);
  const [timetableViewMode, setTimetableViewMode] = useState<
    "matches" | "training"
  >("matches");
  const [activeTimetablePhaseKey, setActiveTimetablePhaseKey] = useState(
    ALL_TIMETABLE_PHASE_KEY,
  );
  const [timetableSearchQuery, setTimetableSearchQuery] = useState("");
  /**
   * Το ΚΕΙΜΕΝΟ της αναζήτησης χωρίς την ημερομηνία: όταν γράφεις «12/11», το μαρκάρισμα (highlight)
   * θα έψαχνε κατά λέξη «12/11» μέσα στα ονόματα, δεν θα έβρισκε τίποτα και θα φαινόταν σαν να μη
   * δούλεψε το φίλτρο. Η ημερομηνία φιλτράρει γραμμές, το κείμενο μαρκάρει.
   */
  const timetableTextQuery = useMemo(
    () => extractDateSearch(timetableSearchQuery)?.rest ?? timetableSearchQuery,
    [timetableSearchQuery],
  );
  const [selectedGalleryImageIndex, setSelectedGalleryImageIndex] = useState<
    number | null
  >(null);
  const [activeGallerySectionKey, setActiveGallerySectionKey] = useState<
    string | null
  >(null);
  const [galleryFolderMenuOpen, setGalleryFolderMenuOpen] = useState(false);
  const [visibleGalleryImageCount, setVisibleGalleryImageCount] = useState(
    GALLERY_IMAGE_BATCH_SIZE,
  );
  const galleryLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const [expandedGalleryVideoIds, setExpandedGalleryVideoIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedTimezone, setSelectedTimezone] = useState<
    TimezoneSelection | null
  >(null);
  const [showBackToTopButton, setShowBackToTopButton] = useState(false);
  const searchParams = useSearchParams();
  /**
   * Deep link από τα email ειδοποιήσεων: `?panel=finals` ανοίγει την τελική
   * κατάταξη, `?panel=timetable` το πρόγραμμα. Εφαρμόζεται ΜΙΑ φορά μετά το
   * hydration (το `useSearchParams` είναι null στο πρώτο render) και δεν
   * ξαναεπιβάλλεται, ώστε να μη «μαχαιρώνει» ό,τι πατάει μετά ο χρήστης.
   */
  const panelFromQuery = useMemo(() => {
    const raw = (searchParams?.get("panel") ?? searchParams?.get("tab") ?? "").toLowerCase();
    const allowed = ["stages", "finals", "gallery", "timetable", "participants", "info", "news"] as const;
    if (raw === "results" || raw === "matches") return "stages" as const;
    if (raw === "standings" || raw === "ranking") return "finals" as const;
    if (raw === "schedule" || raw === "programme" || raw === "program") return "timetable" as const;
    if (raw === "articles") return "news" as const;
    return (allowed as readonly string[]).includes(raw)
      ? (raw as (typeof allowed)[number])
      : null;
  }, [searchParams]);
  const appliedPanelQueryRef = useRef(false);
  useEffect(() => {
    if (appliedPanelQueryRef.current || !panelFromQuery) return;
    appliedPanelQueryRef.current = true;
    setTournamentPanelMode(panelFromQuery);
    setActiveView("tournament");
  }, [panelFromQuery]);
  const preferredStageFromQuery =
    preferredStageDocumentId ??
    stageFromLocation ??
    searchParams?.get("stage") ??
    null;
  const todayStageFromSummary = useMemo(
    () => findStageForToday(summary.stages),
    [summary.stages],
  );
  const [overviewMode, setOverviewMode] = useState<"results" | "ranks">(
    "results",
  );
  const [koRankingRound, setKoRankingRound] = useState<
    KoRankingRound
  >("opening-final");
  const [selectedStageDocumentId, setSelectedStageDocumentId] = useState<
    string | null
  >(
    preferredStageFromQuery ??
      todayStageFromSummary?.documentId ??
      summary.stages[0]?.documentId ??
      null,
  );
  const userSelectedStageRef = useRef(false);
  // Share/deep-link params (?group= / ?match=) apply only to the stage the
  // link opened. TournamentEventsContent is remounted (via key) whenever the
  // selected stage changes, so forwarding the raw URL params would re-open the
  // linked group/match and scroll to it on every stage switch. Null them out
  // as soon as the user navigates stages on their own.
  const [effectiveGroupParam, setEffectiveGroupParam] = useState<string | null>(
    preferredGroupParam,
  );
  const [effectiveMatchParam, setEffectiveMatchParam] = useState<string | null>(
    preferredMatchParam,
  );
  const clearDeepLinkStageParams = () => {
    setEffectiveGroupParam(null);
    setEffectiveMatchParam(null);
  };
  const [liveScreensData, setLiveScreensData] = useState<
    TournamentLiveScreensResponse["data"]
  >([]);
  const [isLiveLoading, setIsLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [eventLiveSessions, setEventLiveSessions] = useState<
    EventLiveSession[]
  >([]);
  const [wsLiveSessions, setWsLiveSessions] = useState<EventLiveSession[]>([]);
  /*
   * Το API φρεσκάρει τη λίστα κάθε 10″. Τα WebSockets ΔΕΝ πρέπει να ξαναχτίζονται
   * τότε: κάθε επανασύνδεση ξαναπαίρνει το αποθηκευμένο μήνυμα του relay (μπορεί να
   * είναι της προηγούμενης μπάλας) και το σερί/τα στατιστικά αναβόσβηναν ανά 10″.
   * Η λίστα διαβάζεται από ref· εξάρτηση μένει μόνο το σταθερό κλειδί των οθονών.
   */
  const eventLiveSessionsRef = useRef<EventLiveSession[]>([]);
  const eventLiveScreenIdsKey = useMemo(
    () =>
      Array.from(
        new Set(
          eventLiveSessions
            .map((session) =>
              String(session.screenId || session.screenIdentifier || "").trim(),
            )
            .filter((value) => value.length > 0),
        ),
      )
        .sort()
        .join("|"),
    [eventLiveSessions],
  );
  useEffect(() => {
    eventLiveSessionsRef.current = eventLiveSessions;
  }, [eventLiveSessions]);
  const [displayEventLiveSessions, setDisplayEventLiveSessions] = useState<
    EventLiveSession[]
  >([]);
  const [externalLiveTableSessions, setExternalLiveTableSessions] = useState<
    LiveSessionItem[]
  >([]);
  const [externalLiveTablesUpdatedAt, setExternalLiveTablesUpdatedAt] =
    useState<string | null>(null);
  const [liveScoreDelayByScreenId, setLiveScoreDelayByScreenId] = useState<
    Record<string, number>
  >({});
  const [expandedLiveSessionIds, setExpandedLiveSessionIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [eventData, setEventData] = useState<EventApiResponse | null>(
    () => initialEventData ?? buildEventShellFromSummary(summary),
  );
  const [hasLoadedFullEventData, setHasLoadedFullEventData] = useState(
    () => Boolean(initialEventData?.data),
  );
  const [isEventDataLoading, setIsEventDataLoading] = useState(false);
  const [eventDataLoadFailed, setEventDataLoadFailed] = useState(false);
  const [participantSortMode, setParticipantSortMode] = useState<
    "registration" | "age" | "ranking"
  >("registration");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const searchParams = new URLSearchParams(window.location.search);
    setStageFromLocation(searchParams.get("stage"));
    /* Deep link: ?view=live ανοίγει κατευθείαν τις ζωντανές κάρτες. */
    if (searchParams.get("view") === "live") {
      setActiveView("live");
      /**
       * Μοναδικό token ανά άνοιγμα (`t=ddHHMM`): το Facebook κρατά την
       * προεπισκόπηση ανά URL, οπότε ένα φρέσκο URL = φρέσκο scrape = κάρτα με
       * τα σκορ της στιγμής που το μοιράζεσαι. Δεν αλλάζει τη σελίδα (το `t`
       * μόνο στο og:image / og:url χρησιμοποιείται).
       */
      const now = new Date();
      const two = (value: number) => String(value).padStart(2, "0");
      const stamp = `${two(now.getDate())}${two(now.getHours())}${two(now.getMinutes())}`;
      const nextParams = new URLSearchParams(window.location.search);
      if (nextParams.get("t") !== stamp) {
        nextParams.set("t", stamp);
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}?${nextParams.toString()}`,
        );
      }
    }
  }, []);

  useEffect(() => {
    if (!preferredStageFromQuery) return;
    setActiveView("tournament");
    setTournamentPanelMode("stages");
    setSelectedStageDocumentId(preferredStageFromQuery);
  }, [preferredStageFromQuery]);
  const [participantAgeDirection, setParticipantAgeDirection] = useState<"asc" | "desc">("asc");
  const [participantRankingDirection, setParticipantRankingDirection] = useState<"asc" | "desc">("asc");
  const [participantSearchQuery, setParticipantSearchQuery] = useState("");
  const [highlightedLiveSessionId, setHighlightedLiveSessionId] = useState<
    string | null
  >(null);
  const [highlightItem, setHighlightItem] = useState<LiveScoreItem | null>(
    null,
  );
  const [videoDrawerSessionId, setVideoDrawerSessionId] = useState<string | null>(null);
  const [videoDrawerVideoId, setVideoDrawerVideoId] = useState<string | null>(null);
  const [videoDrawerLaunchOrigin, setVideoDrawerLaunchOrigin] =
    useState<DrawerLaunchOrigin | null>(null);
  const [videoDrawerSelectedSessionIds, setVideoDrawerSelectedSessionIds] = useState<string[]>([]);
  const [isWideDesktop, setIsWideDesktop] = useState(false);
  const [suppressLiveGridClicks, setSuppressLiveGridClicks] = useState(false);
  const mobileVideoDrawerRef = useRef<HTMLDivElement | null>(null);
  const skipNextLiveTopScrollRef = useRef(false);
  const lastModalCloseAtRef = useRef(0);
  const sessionSnapshotsRef = useRef<Map<string, SessionSnapshot[]>>(new Map());
  const sessionDetailsRef = useRef<Map<string, InningDetailEntry[]>>(new Map());
  const eventLiveDelayHistoryRef = useRef<
    Map<string, DelayedEventLiveSessionEntry[]>
  >(new Map());
  const mergedEventLiveSessionsRef = useRef<EventLiveSession[]>([]);
  const liveScoreDelayByScreenIdRef = useRef<Record<string, number>>({});
  const lastClosedHighlightRef = useRef<{
    sessionId?: string;
    screenId?: string;
    at: number;
  } | null>(null);
  const [hoveredGroupSessionId, setHoveredGroupSessionId] = useState<
    string | null
  >(null);
  const [openGroupSessionId, setOpenGroupSessionId] = useState<string | null>(
    null,
  );
  const tournamentScrollYRef = useRef<number | null>(null);
  const pendingTournamentRestoreYRef = useRef<number | null>(null);
  const previousViewRef = useRef<"tournament" | "live">("tournament");
  const tournamentContentRef = useRef<HTMLDivElement | null>(null);
  const liveContentRef = useRef<HTMLDivElement | null>(null);
  const screenSocketKeysRef = useRef<string>("");
  const lastStructuralRefreshAtRef = useRef(0);
  const derivedClubDocumentId =
    summary.clubDocumentId ||
    eventLiveSessions.find((session) => session.clubId)?.clubId ||
    null;

  useEffect(() => {
    liveScoreDelayByScreenIdRef.current = liveScoreDelayByScreenId;
  }, [liveScoreDelayByScreenId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(
        tournamentLiveScoreDelayStorageKey(summary.documentId),
      );
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      const next: Record<string, number> = {};
      Object.entries(parsed).forEach(([screenId, value]) => {
        const delay = Number(value);
        if (screenId && Number.isFinite(delay) && delay >= 0) {
          next[screenId] = Math.min(LIVE_SCORE_DELAY_MAX_SECONDS, delay);
        }
      });
      setLiveScoreDelayByScreenId(next);
    } catch {}
  }, [summary.documentId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        tournamentLiveScoreDelayStorageKey(summary.documentId),
        JSON.stringify(liveScoreDelayByScreenId),
      );
    } catch {}
  }, [summary.documentId, liveScoreDelayByScreenId]);

  const applyLiveScoreDelayPayload = useCallback((payload: WsTournamentPayload) => {
    if (payload.type !== LIVE_SCORE_DELAY_EVENT && payload.type !== "LIVE_SCORE_DELAY_UPDATED") {
      return false;
    }
    const screenId = String(payload.screenIdentifier ?? payload.screenId ?? "").trim();
    const delaySeconds = Number(payload.delaySeconds);
    if (!screenId || !Number.isFinite(delaySeconds) || delaySeconds < 0) {
      return true;
    }
    setLiveScoreDelayByScreenId((prev) => ({
      ...prev,
      [screenId]: Math.min(
        LIVE_SCORE_DELAY_MAX_SECONDS,
        Math.max(0, delaySeconds),
      ),
    }));
    return true;
  }, []);

  const recordSnapshot = (sessionKey: string | undefined | null, snapshot: SessionSnapshot) => {
    if (!sessionKey) return;
    const map = sessionSnapshotsRef.current;
    const prev = map.get(sessionKey) ?? [];
    const next = [...prev, snapshot];
    if (next.length > 300) next.splice(0, next.length - 300);
    map.set(sessionKey, next);
  };

  const resolveFallbackInningsDetail = (sessionKey: string | undefined | null) => {
    if (!sessionKey) return undefined;
    const snapshots = sessionSnapshotsRef.current.get(sessionKey);
    if (!snapshots) return undefined;
    const detail = buildInningsDetailFromSnapshots(snapshots);
    return detail.length > 0 ? detail : undefined;
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const nextLocale =
      window.navigator.languages?.find(
        (value) => typeof value === "string" && value.trim(),
      ) ||
      window.navigator.language ||
      null;
    setBrowserLocale(nextLocale);
  }, []);

  const fetchEventPayload = useCallback(async () => {
    const response = await fetch(
      `/event-data/${encodeURIComponent(summary.documentId)}`,
      {
        cache: "no-store",
      },
    );
    if (!response.ok) throw new Error("Failed to load event data.");
    return (await response.json().catch(() => null)) as EventApiResponse | null;
  }, [summary.documentId]);

  const fetchStageMatchesPayload = useCallback(async (stageDocumentId: string) => {
    const response = await fetch(
      `/api/event-stages/${encodeURIComponent(stageDocumentId)}/matches`,
      {
        cache: "no-store",
      },
    );
    if (!response.ok) throw new Error("Failed to load stage matches.");
    const payload = (await response.json().catch(() => null)) as
      | { matches?: unknown[] }
      | null;
    return Array.isArray(payload?.matches) ? payload.matches : [];
  }, []);

  const fetchStageStandingsPayload = useCallback(async (stageDocumentId: string, round?: string | null) => {
    const params = new URLSearchParams();
    if (round === "opening-final" || round === "r16-final") {
      params.set("mode", "opening_round_final_standing");
    } else if (round) {
      params.set("round", round);
    }
    const suffix = params.toString() ? `?${params.toString()}` : "";
    const response = await fetch(
      `/api/event-stages/${encodeURIComponent(stageDocumentId)}/standings${suffix}`,
      {
        cache: "no-store",
      },
    );
    if (!response.ok) throw new Error("Failed to load stage standings.");
    const payload = (await response.json().catch(() => null)) as
      | { results?: unknown[]; data?: unknown[]; standings?: unknown[] }
      | null;
    if (Array.isArray(payload?.results)) return payload.results;
    if (Array.isArray(payload?.data)) return payload.data;
    return Array.isArray(payload?.standings) ? payload.standings : [];
  }, []);

  const fetchFinalResultsPayload = useCallback(async () => {
    const response = await fetch(
      `/api/events/${encodeURIComponent(summary.documentId)}/final-results`,
      {
        cache: "no-store",
      },
    );
    if (!response.ok) throw new Error("Failed to load final results.");
    const payload = (await response.json().catch(() => null)) as
      | { data?: unknown[] }
      | null;
    return Array.isArray(payload?.data) ? payload.data : [];
  }, [summary.documentId]);

  const replaceStageField = useCallback(
    (stageDocumentId: string, field: "groups" | "results", value: unknown[]) => {
      setEventData((current) => {
        if (!current?.data?.event_stages) return current;
        const currentStages = toRelationArray(current.data.event_stages);
        let changed = false;
        const nextStages = currentStages.map((stage, index) => {
          const normalizedStage = normalizeEntity(
            stage,
            `stage-${index}`,
          ) as { documentId?: string | null };
          if (normalizedStage.documentId !== stageDocumentId) return stage;
          changed = true;
          return withEntityField(stage, field, value);
        }) as unknown as NonNullable<EventApiResponse["data"]>["event_stages"];

        if (!changed) return current;
        return {
          ...current,
          data: {
            ...current.data,
            event_stages: nextStages,
          },
        };
      });
    },
    [],
  );

  const withStageResults = useCallback(
    (
      payload: EventApiResponse | null,
      stageDocumentId: string,
      results: unknown[],
    ): EventApiResponse | null => {
      if (!payload?.data?.event_stages) return payload;
      const stages = toRelationArray(payload.data.event_stages);
      let changed = false;
      const nextStages = stages.map((stage, index) => {
        const normalizedStage = normalizeEntity(
          stage,
          `stage-${index}`,
        ) as { documentId?: string | null };
        if (normalizedStage.documentId !== stageDocumentId) return stage;
        changed = true;
        return withEntityField(stage, "results", results);
      }) as unknown as NonNullable<EventApiResponse["data"]>["event_stages"];

      if (!changed) return payload;
      return {
        ...payload,
        data: {
          ...payload.data,
          event_stages: nextStages,
        },
      };
    },
    [],
  );

  const replaceFinalResults = useCallback((value: unknown[]) => {
    setEventData((current) => {
      if (!current?.data) return current;
      return {
        ...current,
        data: {
          ...current.data,
          final_standings_published:
            value.length > 0
              ? true
              : current.data.final_standings_published,
          results_final:
            value as unknown as StrapiFinalResult[],
        },
      };
    });
  }, []);

  const refreshStageMatches = useCallback(
    async (stageDocumentId: string) => {
      if (!stageDocumentId) return;
      try {
        const matches = (await fetchStageMatchesPayload(
          stageDocumentId,
        )) as StrapiGroup[];
        replaceStageField(stageDocumentId, "groups", matches);
      } catch {
        // Keep current stage UI on transient targeted refresh failures.
      }
    },
    [fetchStageMatchesPayload, replaceStageField],
  );

  const refreshStageStandings = useCallback(
    async (stageDocumentId: string, round?: string | null) => {
      if (!stageDocumentId) return;
      try {
        const standings = (await fetchStageStandingsPayload(
          stageDocumentId,
          round,
        )) as StrapiResult[];
        replaceStageField(stageDocumentId, "results", standings);
      } catch {
        // Keep current stage UI on transient targeted refresh failures.
      }
    },
    [fetchStageStandingsPayload, replaceStageField],
  );

  const refreshFinalResults = useCallback(async () => {
    try {
      const finals = await fetchFinalResultsPayload();
      replaceFinalResults(finals);
    } catch {
      // Keep current final results UI on transient targeted refresh failures.
    }
  }, [fetchFinalResultsPayload, replaceFinalResults]);

  const refreshEventData = useCallback(async () => {
    if (!hasLoadedFullEventData) {
      setIsEventDataLoading(true);
      setEventDataLoadFailed(false);
    }
    try {
      let payload = await fetchEventPayload();
      if (
        activeView === "tournament" &&
        tournamentPanelMode === "stages" &&
        overviewMode === "ranks" &&
        selectedStageDocumentId
      ) {
        const round = getEventDataStageRankingRoundParam(
          payload,
          selectedStageDocumentId,
          koRankingRound,
        );
        const standings = await fetchStageStandingsPayload(
          selectedStageDocumentId,
          round,
        );
        payload = withStageResults(payload, selectedStageDocumentId, standings);
      }
      setEventData((current) => {
        const currentSerialized = JSON.stringify(current);
        const nextSerialized = JSON.stringify(payload);
        return currentSerialized === nextSerialized ? current : payload;
      });
      setHasLoadedFullEventData(true);
      setEventDataLoadFailed(false);
    } catch {
      // Keep current UI state and data on transient refresh failures.
      if (!hasLoadedFullEventData) {
        setEventDataLoadFailed(true);
      }
    } finally {
      setIsEventDataLoading(false);
    }
  }, [
    activeView,
    fetchEventPayload,
    fetchStageStandingsPayload,
    hasLoadedFullEventData,
    koRankingRound,
    overviewMode,
    selectedStageDocumentId,
    tournamentPanelMode,
    withStageResults,
  ]);

  const refreshEventLiveSessions = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/tournaments/${encodeURIComponent(summary.documentId)}/live-sessions`,
        {
          cache: "no-store",
        },
      );
      const payload = (await response.json().catch(() => ({ data: [] }))) as {
        data?: EventLiveSession[];
      };
      if (!response.ok) {
        throw new Error("Failed to load event live sessions.");
      }

      const nextSessions = Array.isArray(payload.data) ? payload.data : [];
      nextSessions.forEach((session) => {
        const sessionKey = String(session.sessionId || session.screenId || "").trim();
        const state = session.state || {};
        recordSnapshot(sessionKey, {
          innings:
            (state.inningsCount ?? state.inningsA ?? state.inningsB ?? 0) || 1,
          player1Points: state.scoreA ?? 0,
          player2Points: state.scoreB ?? 0,
        });
        if (!state.inningsDetail || state.inningsDetail.length === 0) {
          const cached =
            sessionDetailsRef.current.get(sessionKey) ??
            resolveFallbackInningsDetail(sessionKey);
          if (cached?.length) {
            state.inningsDetail = cached;
          }
        }
        if (state.inningsDetail && state.inningsDetail.length > 0) {
          sessionDetailsRef.current.set(sessionKey, state.inningsDetail);
        }
      });
      setEventLiveSessions(nextSessions);
    } catch {
      /* Προσωρινή αποτυχία δεν σβήνει τις κάρτες — μένει η τελευταία γνωστή εικόνα. */
    }
  }, [summary.documentId]);

  useEffect(() => {
    if (!summary.externalLiveScoresEnabled) {
      setExternalLiveTableSessions([]);
      setExternalLiveTablesUpdatedAt(null);
      return;
    }

    if (activeView !== "live") {
      return;
    }

    let cancelled = false;

    const refreshExternalLiveTables = async () => {
      try {
        const liveTablesParams = new URLSearchParams();
        liveTablesParams.set("competitionIdx", summary.externalLiveCompetitionIdx ?? "");
        liveTablesParams.set("source", summary.externalLiveSource ?? "five-six");
        if (summary.externalLiveKozoomEventId) {
          liveTablesParams.set("kozoomEventId", summary.externalLiveKozoomEventId);
        }
        const response = await fetch(
          `/api/tournaments/${encodeURIComponent(summary.documentId)}/external-live-tables?${liveTablesParams.toString()}`,
          { cache: "no-store" },
        );
        const payload = (await response.json().catch(() => ({ data: [] }))) as {
          data?: LiveSessionItem[];
          updatedAt?: string | null;
        };
        if (cancelled) return;
        setExternalLiveTableSessions(Array.isArray(payload.data) ? payload.data : []);
        setExternalLiveTablesUpdatedAt(
          typeof payload.updatedAt === "string" ? payload.updatedAt : null,
        );
      } catch {
        if (!cancelled) {
          setExternalLiveTableSessions([]);
          setExternalLiveTablesUpdatedAt(null);
        }
      }
    };

    void refreshExternalLiveTables();
    const interval = window.setInterval(refreshExternalLiveTables, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [
    activeView,
    summary.documentId,
    summary.externalLiveScoresEnabled,
    summary.externalLiveCompetitionIdx,
  ]);

  useEffect(() => {
    if (activeView !== "tournament") {
      return;
    }
    void refreshEventData();
  }, [activeView, refreshEventData]);

  useEffect(() => {
    if (activeView !== "tournament") return;

    let cancelled = false;

    const refreshVisibleEventData = async () => {
      await refreshEventData();
      if (cancelled) return;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") return;
      void refreshVisibleEventData();
    };

    const handleFocus = () => {
      void refreshVisibleEventData();
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void refreshVisibleEventData();
    }, EVENT_FALLBACK_POLL_MS);

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
    };
  }, [activeView, refreshEventData]);

  useEffect(() => {
    if (previousViewRef.current === "tournament" && activeView === "live") {
      tournamentScrollYRef.current = window.scrollY;
    }

    if (
      previousViewRef.current === "live" &&
      activeView === "tournament" &&
      tournamentScrollYRef.current !== null
    ) {
      pendingTournamentRestoreYRef.current = tournamentScrollYRef.current;
    }

    previousViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    if (
      activeView !== "tournament" ||
      pendingTournamentRestoreYRef.current === null
    )
      return;

    const restoreY = pendingTournamentRestoreYRef.current;
    const restoreScroll = () => {
      window.scrollTo({ top: restoreY, behavior: "auto" });
    };

    const frameOne = requestAnimationFrame(restoreScroll);
    const frameTwo = requestAnimationFrame(() => {
      requestAnimationFrame(restoreScroll);
    });
    const timeoutOne = window.setTimeout(restoreScroll, 80);
    const timeoutTwo = window.setTimeout(restoreScroll, 180);
    const timeoutThree = window.setTimeout(restoreScroll, 320);
    let attempts = 0;
    const interval = window.setInterval(() => {
      restoreScroll();
      attempts += 1;
      if (attempts >= 8) {
        window.clearInterval(interval);
        pendingTournamentRestoreYRef.current = null;
      }
    }, 120);
    const timeoutFinal = window.setTimeout(() => {
      restoreScroll();
      pendingTournamentRestoreYRef.current = null;
      window.clearInterval(interval);
    }, 1000);

    return () => {
      cancelAnimationFrame(frameOne);
      cancelAnimationFrame(frameTwo);
      window.clearTimeout(timeoutOne);
      window.clearTimeout(timeoutTwo);
      window.clearTimeout(timeoutThree);
      window.clearTimeout(timeoutFinal);
      window.clearInterval(interval);
    };
  }, [activeView, eventData, selectedStageDocumentId]);

  useEffect(() => {
    if (activeView !== "live") return;

    let cancelled = false;

    const fetchLiveScreens = async () => {
      try {
        setIsLiveLoading(true);
        setLiveError(null);
        const response = await fetch("/api/admin/tournament/live-screens", {
          cache: "no-store",
        });
        const payload = (await response
          .json()
          .catch(() => null)) as TournamentLiveScreensResponse | null;

        if (!response.ok || !payload?.success) {
          throw new Error(
            payload?.error || "Failed to load live tournament screens.",
          );
        }

        if (!cancelled) {
          setLiveScreensData(Array.isArray(payload.data) ? payload.data : []);
        }
      } catch (error) {
        if (!cancelled) {
          setLiveError(
            error instanceof Error
              ? error.message
              : "Failed to load live tournament screens.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLiveLoading(false);
        }
      }
    };

    void fetchLiveScreens();
    const interval = window.setInterval(fetchLiveScreens, 10000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [activeView]);

  useEffect(() => {
    let cancelled = false;

    const runRefresh = async () => {
      await refreshEventLiveSessions();
      if (cancelled) return;
    };

    void runRefresh();
    const interval = window.setInterval(
      runRefresh,
      LIVE_SESSIONS_FALLBACK_POLL_MS,
    );
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [refreshEventLiveSessions]);

  useEffect(() => {
    const wsUrl = normalizeWebSocketUrl(
      process.env.NEXT_PUBLIC_WS_ENDPOINT ||
        process.env.NEXT_PUBLIC_WS_URL ||
        "wss://ws.billiardtoday.com/ws",
    );
    const params = new URLSearchParams();
    if (WS_TOKEN) params.set("token", WS_TOKEN);
    wsUrl.search = params.toString();

    const socket = new WebSocket(wsUrl.toString());
    let isClosed = false;

    socket.onopen = () => {
      socket.send(
        JSON.stringify({
          type: "subscribe:event",
          eventId: summary.documentId,
        }),
      );
    };

    socket.onmessage = (event) => {
      if (isClosed) return;
      try {
        const payload = JSON.parse(
          String(event.data || "{}"),
        ) as WsTournamentPayload;
        if (applyLiveScoreDelayPayload(payload)) return;
        if (String(payload.eventId || "").trim() !== String(summary.documentId)) {
          return;
        }

        if (payload.type === "stage_matches_dirty" && payload.stageId) {
          void refreshStageMatches(String(payload.stageId));
          return;
        }

        if (payload.type === "stage_standings_dirty" && payload.stageId) {
          const stageId =
            activeView === "tournament" &&
            tournamentPanelMode === "stages" &&
            overviewMode === "ranks" &&
            selectedStageDocumentId
              ? selectedStageDocumentId
              : String(payload.stageId);
          const round =
            stageId === selectedStageDocumentId &&
            overviewMode === "ranks"
              ? getEventDataStageRankingRoundParam(eventData, stageId, koRankingRound)
              : null;
          void refreshStageStandings(stageId, round);
          return;
        }

        if (payload.type === "final_results_dirty") {
          void refreshFinalResults();
          return;
        }

        if (
          payload.type === "event_shell_dirty" ||
          payload.type === "timetable_dirty"
        ) {
          const now = Date.now();
          if (now - lastStructuralRefreshAtRef.current < 1500) return;
          lastStructuralRefreshAtRef.current = now;
          void refreshEventData();
          return;
        }

        if (
          (payload.type === "SESSION_ASSIGNED" ||
            payload.type === "SESSION_UPDATED") &&
          String(payload.eventId || payload.session?.eventId || "").trim() ===
            String(summary.documentId)
        ) {
          void refreshEventLiveSessions();
        }
      } catch {
        // Ignore malformed payloads from unrelated channels.
      }
    };

    return () => {
      isClosed = true;
      try {
        socket.close();
      } catch {
        // ignore close errors
      }
    };
  }, [
    refreshFinalResults,
    refreshEventData,
    refreshEventLiveSessions,
    refreshStageMatches,
    refreshStageStandings,
    activeView,
    eventData,
    koRankingRound,
    overviewMode,
    selectedStageDocumentId,
    summary.documentId,
    tournamentPanelMode,
    applyLiveScoreDelayPayload,
  ]);

  useEffect(() => {
    if (!derivedClubDocumentId) {
      setWsLiveSessions([]);
      return;
    }

    const wsUrl = normalizeWebSocketUrl(
      process.env.NEXT_PUBLIC_WS_ENDPOINT ||
        process.env.NEXT_PUBLIC_WS_URL ||
        "wss://ws.billiardtoday.com/ws",
    );
    const params = new URLSearchParams();
    if (WS_TOKEN) params.set("token", WS_TOKEN);

    wsUrl.search = params.toString();

    const socket = new WebSocket(wsUrl.toString());

    const upsertLiveSession = (item: EventLiveSession) => {
      setWsLiveSessions((prev) => {
        const next = mergeLiveSessions([item], prev);
        return next.sort((a, b) =>
          (b.updatedAt || "").localeCompare(a.updatedAt || ""),
        );
      });
    };

    socket.onopen = () => {
      socket.send(
        JSON.stringify({
          type: "subscribe:club",
          clubId: derivedClubDocumentId,
        }),
      );
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(
          String(event.data || "{}"),
        ) as WsTournamentPayload;
        if (applyLiveScoreDelayPayload(payload)) return;
        const payloadClubId = String(
          payload.clubId ?? payload.session?.clubId ?? "",
        );
        if (payloadClubId !== String(derivedClubDocumentId)) return;

        if (
          (payload.type === "SESSION_ASSIGNED" ||
            payload.type === "SESSION_UPDATED") &&
          payload.session &&
          typeof payload.session === "object"
        ) {
          const sessionObj = payload.session;
          const sessionDocumentId =
            typeof sessionObj.documentId === "string" &&
            sessionObj.documentId.trim().length > 0
              ? sessionObj.documentId.trim()
              : null;
          const lifecycleSessionId = String(
            sessionObj.documentId ??
              payload.sessionId ??
              sessionObj.id ??
              payload.screenIdentifier ??
              payload.screenId ??
              "",
          ).trim();
          const lifecycleScreenId = String(
            payload.screenIdentifier ??
              payload.screenId ??
              sessionObj.screenIdentifier ??
              "",
          ).trim();
          const lifecycleStatus =
            String(
              (payload.session?.sessionStatus ??
                payload.session?.status ??
                payload.type) ||
                "",
            ).trim() || null;

          /* Παλιό lifecycle μήνυμα άλλης session στην ίδια οθόνη: δεν αγγίζει τη νέα. */
          const apiSessionForLifecycleScreen = eventLiveSessionsRef.current.find(
            (entry) =>
              String(entry.screenIdentifier ?? entry.screenId ?? "").trim() ===
              lifecycleScreenId,
          );
          if (
            apiSessionForLifecycleScreen &&
            lifecycleSessionId &&
            String(apiSessionForLifecycleScreen.sessionId ?? "").trim() !== lifecycleSessionId
          ) {
            return;
          }

          if (
            payload.ended === true ||
            lifecycleStatus === "finished" ||
            lifecycleStatus === "cancelled"
          ) {
            setWsLiveSessions((prev) =>
              prev.filter(
                (entry) =>
                  entry.sessionId !== lifecycleSessionId &&
                  entry.documentId !== lifecycleSessionId &&
                  entry.id !== lifecycleSessionId &&
                  entry.screenId !== lifecycleScreenId &&
                  entry.screenIdentifier !== lifecycleScreenId,
              ),
            );
            return;
          }

          /* Ζωντανή εικόνα (score:update) που κρατάμε ήδη για την ίδια session/οθόνη. */
          const liveSnapshot =
            wsLiveSessions.find((entry) => entry.sessionId === lifecycleSessionId) ??
            (lifecycleScreenId
              ? wsLiveSessions.find((entry) => entry.screenId === lifecycleScreenId)
              : undefined);

          upsertLiveSession({
            id: lifecycleSessionId || lifecycleScreenId || "unknown-session",
            documentId:
              sessionDocumentId ||
              lifecycleSessionId ||
              lifecycleScreenId ||
              "",
            sessionId:
              lifecycleSessionId || lifecycleScreenId || "unknown-session",
            screenId: lifecycleScreenId || null,
            screenIdentifier: lifecycleScreenId || null,
            liveVideos: normalizeLiveVideoEntries(
              sessionObj.liveVideos ??
                sessionObj.live_videos ??
                sessionObj.youtubeVideoId ??
                sessionObj.videoId,
            ),
            updatedAt: new Date().toISOString(),
            clubId: derivedClubDocumentId,
            eventId:
              typeof sessionObj.eventId === "string"
                ? sessionObj.eventId
                : null,
            eventStageId:
              typeof sessionObj.eventStageId === "string"
                ? sessionObj.eventStageId
                : null,
            groupNumber:
              typeof sessionObj.groupNumber === "number"
                ? sessionObj.groupNumber
                : typeof sessionObj.groupNumber === "string"
                  ? Number(sessionObj.groupNumber)
                  : null,
            player1DocumentId:
              typeof sessionObj.player1DocumentId === "string"
                ? sessionObj.player1DocumentId
                : null,
            player2DocumentId:
              typeof sessionObj.player2DocumentId === "string"
                ? sessionObj.player2DocumentId
                : null,
            player1Name: resolveEventSessionPlayerName(sessionObj, "A"),
            player2Name: resolveEventSessionPlayerName(sessionObj, "B"),
            sessionStatus: lifecycleStatus,
            state: {
              scoreA: Number(sessionObj.player1_points ?? 0) || 0,
              scoreB: Number(sessionObj.player2_points ?? 0) || 0,
              inningsA: Number(sessionObj.player1_innings ?? 0) || 0,
              inningsB: Number(sessionObj.player2_innings ?? 0) || 0,
              inningsCount: Math.max(
                Number(sessionObj.player1_innings ?? 0) || 0,
                Number(sessionObj.player2_innings ?? 0) || 0,
              ),
              bestRunA: Number(sessionObj.player1_high_run ?? 0) || 0,
              bestRunB: Number(sessionObj.player2_high_run ?? 0) || 0,
              bestRun2A: Number(sessionObj.player1_high_run_2 ?? 0) || 0,
              bestRun2B: Number(sessionObj.player2_high_run_2 ?? 0) || 0,
              playerAName:
                resolveEventSessionPlayerName(sessionObj, "A", "Player A") ?? "Player A",
              playerBName:
                resolveEventSessionPlayerName(sessionObj, "B", "Player B") ?? "Player B",
              playerACountry:
                typeof sessionObj.state?.playerACountry === "string"
                  ? sessionObj.state.playerACountry
                  : typeof sessionObj.player1Country === "string"
                  ? sessionObj.player1Country
                  : null,
              playerBCountry:
                typeof sessionObj.state?.playerBCountry === "string"
                  ? sessionObj.state.playerBCountry
                  : typeof sessionObj.player2Country === "string"
                  ? sessionObj.player2Country
                  : null,
              playerAPhotoUrl:
                typeof sessionObj.state?.playerAPhotoUrl === "string"
                  ? sessionObj.state.playerAPhotoUrl
                  : typeof sessionObj.player1PhotoUrl === "string"
                  ? sessionObj.player1PhotoUrl
                  : null,
              playerAPhotoMainUrl:
                typeof sessionObj.state?.playerAPhotoMainUrl === "string"
                  ? sessionObj.state.playerAPhotoMainUrl
                  : typeof sessionObj.player1PhotoMainUrl === "string"
                    ? sessionObj.player1PhotoMainUrl
                    : null,
              playerBPhotoUrl:
                typeof sessionObj.state?.playerBPhotoUrl === "string"
                  ? sessionObj.state.playerBPhotoUrl
                  : typeof sessionObj.player2PhotoUrl === "string"
                  ? sessionObj.player2PhotoUrl
                  : null,
              playerBPhotoMainUrl:
                typeof sessionObj.state?.playerBPhotoMainUrl === "string"
                  ? sessionObj.state.playerBPhotoMainUrl
                  : typeof sessionObj.player2PhotoMainUrl === "string"
                    ? sessionObj.player2PhotoMainUrl
                    : null,
              progress: Number(sessionObj.progress ?? 0) || 0,
              /* Χωρίς πραγματικό ρολόι βολών ΔΕΝ στέλνουμε 40: το Live ζωγράφιζε
                 μπάρα χρόνου (κόκκινη, στο 0) που αναβόσβηνε σε κάθε μήνυμα. */
              totalBlocks:
                Number(sessionObj.totalBlocks ?? sessionObj.total_blocks ?? 0) || 0,
              isRunning: lifecycleStatus === "in_progress",
              /*
               * Το SESSION_UPDATED είναι κανάλι lifecycle, όχι σκορ: φτάνει σε
               * κάθε εγγραφή/cron με ό,τι πρόλαβε το τελευταίο POST. Γράφοντας
               * από πάνω στο ζωντανό μήνυμα, το σερί «ανεβοκατέβαινε» και οι
               * μπάρες χρόνου αναβόσβηναν για λίγο. Αν κρατάμε ήδη ζωντανή
               * εικόνα για την ίδια session, μένουν τα νούμερα εκείνης.
               */
              ...(liveSnapshot?.state
                ? {
                    scoreA: liveSnapshot.state.scoreA,
                    scoreB: liveSnapshot.state.scoreB,
                    inningsA: liveSnapshot.state.inningsA,
                    inningsB: liveSnapshot.state.inningsB,
                    inningsCount: liveSnapshot.state.inningsCount,
                    bestRunA: liveSnapshot.state.bestRunA,
                    bestRunB: liveSnapshot.state.bestRunB,
                    bestRun2A: liveSnapshot.state.bestRun2A,
                    bestRun2B: liveSnapshot.state.bestRun2B,
                    runA: liveSnapshot.state.runA,
                    runB: liveSnapshot.state.runB,
                    liveRunA: liveSnapshot.state.liveRunA,
                    liveRunB: liveSnapshot.state.liveRunB,
                    current: liveSnapshot.state.current,
                    progress: liveSnapshot.state.progress,
                    totalBlocks: liveSnapshot.state.totalBlocks,
                    timeoutsA: liveSnapshot.state.timeoutsA,
                    timeoutsB: liveSnapshot.state.timeoutsB,
                    maxTimeoutsA: liveSnapshot.state.maxTimeoutsA,
                    maxTimeoutsB: liveSnapshot.state.maxTimeoutsB,
                    /* Το Swap του desk αλλάζει πλευρές: τα ονόματα του Strapi μένουν
                       τα παλιά, άρα κρατάμε ό,τι ήρθε ζωντανά. */
                    playerAName: liveSnapshot.state.playerAName,
                    playerBName: liveSnapshot.state.playerBName,
                    isRunning:
                      liveSnapshot.state.isRunning ?? lifecycleStatus === "in_progress",
                  }
                : {}),
              tournamentName:
                typeof sessionObj.eventTitle === "string"
                  ? sessionObj.eventTitle
                  : null,
              stageName:
                typeof sessionObj.stageTitle === "string"
                  ? sessionObj.stageTitle
                  : null,
              groupName:
                typeof sessionObj.groupLabel === "string"
                  ? sessionObj.groupLabel
                  : null,
              tableName:
                typeof sessionObj.tableNumber === "string"
                  ? sessionObj.tableNumber
                  : null,
            },
          });
          return;
        }

        if (payload.type !== "score:update") return;
        /*
         * ΚΑΙ όταν ο αγώνας υπάρχει στη λίστα (από το API), τα ζωντανά μηνύματα
         * περνούν: το σερί που γράφεται στο πληκτρολόγιο (liveRun) υπάρχει ΜΟΝΟ
         * εκεί, το API το ξέρει μετά το Enter. Το merge δίνει προτεραιότητα στο
         * ζωντανό μήνυμα, άρα το σκορ φαίνεται αμέσως και όχι σε 20".
         */
        if (payload.ended === true) {
          const endedSessionId = String(payload.sessionId ?? "");
          const endedScreenId = String(payload.screenId ?? "");
          setWsLiveSessions((prev) =>
            prev.filter(
              (entry) =>
                entry.sessionId !== endedSessionId &&
                entry.documentId !== endedSessionId &&
                entry.id !== endedSessionId &&
                entry.screenId !== endedScreenId &&
                entry.screenIdentifier !== endedScreenId,
            ),
          );
          return;
        }

        const players = Array.isArray(payload.players) ? payload.players : [];
        const playerA = players[0] ?? {};
        const playerB = players[1] ?? {};
        const sessionId = String(
          payload.sessionId ?? payload.screenId ?? "",
        ).trim();
        const screenId = String(payload.screenId ?? "").trim();
        /*
         * Το relay κρατά το ΤΕΛΕΥΤΑΙΟ μήνυμα ανά οθόνη και το ξαναστέλνει σε κάθε
         * νέο επισκέπτη. Όταν στο ίδιο τραπέζι άνοιξε ΝΕΟΣ αγώνας, αυτό το μήνυμα
         * ζωγράφιζε το σκορ του προηγούμενου («το 2ο ξεκίνησε από 2-0»). Αν το API
         * ξέρει άλλη session για την ίδια οθόνη, το μήνυμα είναι παλιό → αγνοείται.
         */
        const apiSessionForScreen = eventLiveSessionsRef.current.find(
          (entry) =>
            String(entry.screenIdentifier ?? entry.screenId ?? "").trim() === screenId,
        );
        if (
          apiSessionForScreen &&
          sessionId &&
          String(apiSessionForScreen.sessionId ?? "").trim() !== sessionId
        ) {
          return;
        }
        const existingSession =
          wsLiveSessions.find((entry) => entry.screenId === screenId) ??
          wsLiveSessions.find((entry) => entry.sessionId === sessionId);
        const current: "A" | "B" | undefined =
          payload.current ??
          (payload.activePlayer === 1
            ? "A"
            : payload.activePlayer === 2
              ? "B"
              : undefined);
        const incomingPlayerAName = resolveTournamentPayloadPlayerName(
          playerA,
          existingSession?.state?.playerAName ?? existingSession?.player1Name ?? null,
        );
        const incomingPlayerBName = resolveTournamentPayloadPlayerName(
          playerB,
          existingSession?.state?.playerBName ?? existingSession?.player2Name ?? null,
        );
        const nextPlayerAName = isPlaceholderPlayerName(incomingPlayerAName)
          ? (existingSession?.state?.playerAName ??
            existingSession?.player1Name ??
            null)
          : incomingPlayerAName;
        const nextPlayerBName = isPlaceholderPlayerName(incomingPlayerBName)
          ? (existingSession?.state?.playerBName ??
            existingSession?.player2Name ??
            null)
          : incomingPlayerBName;
        const liveInningsDetail = Array.isArray(payload.inningsDetail)
          ? (payload.inningsDetail as InningDetailEntry[])
          : undefined;
        upsertLiveSession({
          id: sessionId || screenId || "unknown-session",
          documentId: sessionId || screenId || "unknown-session",
          sessionId: sessionId || screenId || "unknown-session",
          screenId: screenId || null,
          screenIdentifier: screenId || null,
          updatedAt:
            typeof payload.ts === "number" && Number.isFinite(payload.ts)
              ? new Date(payload.ts).toISOString()
              : new Date().toISOString(),
          clubId: derivedClubDocumentId,
          eventId: null,
          eventStageId: null,
          groupNumber: null,
          player1DocumentId: null,
          player2DocumentId: null,
          player1Name: nextPlayerAName,
          player2Name: nextPlayerBName,
          sessionStatus: payload.isRunning ? "in_progress" : "pending",
          state: {
            scoreA: Number(playerA.points ?? 0) || 0,
            scoreB: Number(playerB.points ?? 0) || 0,
            runA: Number(playerA.run ?? 0) || 0,
            runB: Number(playerB.run ?? 0) || 0,
            liveRunA: Number(playerA.liveRun ?? playerA.run ?? 0) || 0,
            liveRunB: Number(playerB.liveRun ?? playerB.run ?? 0) || 0,
            inningsA: Number(playerA.innings ?? 0) || 0,
            inningsB: Number(playerB.innings ?? 0) || 0,
            inningsCount: Math.max(
              Number(playerA.innings ?? 0) || 0,
              Number(playerB.innings ?? 0) || 0,
            ),
            bestRunA: Number(playerA.hr ?? 0) || 0,
            bestRunB: Number(playerB.hr ?? 0) || 0,
            bestRun2A:
              Number(
                playerA.hr2 ??
                  deriveSecondHighRunFromInnings(liveInningsDetail, "A") ??
                  0,
              ) || 0,
            bestRun2B:
              Number(
                playerB.hr2 ??
                  deriveSecondHighRunFromInnings(liveInningsDetail, "B") ??
                  0,
              ) || 0,
            avgFormattedA:
              typeof playerA.avgFormatted === "string"
                ? playerA.avgFormatted
                : undefined,
            avgFormattedB:
              typeof playerB.avgFormatted === "string"
                ? playerB.avgFormatted
                : undefined,
            accPercentA:
              typeof playerA.accPercent === "number"
                ? playerA.accPercent
                : undefined,
            accPercentB:
              typeof playerB.accPercent === "number"
                ? playerB.accPercent
                : undefined,
            playerAName: nextPlayerAName ?? "Player A",
            playerBName: nextPlayerBName ?? "Player B",
            playerACountry:
              typeof playerA.country === "string" ? playerA.country : null,
            playerBCountry:
              typeof playerB.country === "string" ? playerB.country : null,
            progress: Number(payload.progress ?? 0) || 0,
            /*
             * Το ρολόι το ορίζει η ΠΗΓΗ: το desk το ανάβει/σβήνει (totalBlocks 0 = κρυφό),
             * οι φυσικές οθόνες στέλνουν 40 όπως πριν. Σταθερό 40 εδώ έσβηνε την μπάρα
             * του desk κάθε φορά που περνούσε μήνυμα από αυτό το socket.
             */
            totalBlocks: Number(
              payload.totalBlocks ??
                (String(screenId || "").trim() ? 40 : 0),
            ) || 0,
            isRunning: Boolean(payload.isRunning),
            /* Timeouts: ό,τι στέλνει η πηγή (το desk τα ανάβει/σβήνει, 0 = κρυφά). */
            timeoutsA: Number(playerA.timeoutsUsed ?? 0) || 0,
            timeoutsB: Number(playerB.timeoutsUsed ?? 0) || 0,
            maxTimeoutsA: Number(playerA.maxTimeouts ?? 0) || 0,
            maxTimeoutsB: Number(playerB.maxTimeouts ?? 0) || 0,
            inningsDetail: liveInningsDetail,
            current,
          },
        });
      } catch {
        // ignore malformed payloads
      }
    };

    return () => {
      socket.close();
    };
    /* ΟΧΙ `eventLiveSessions` εδώ: το 10″ poll ξανάχτιζε το socket και το relay
       ξανάπαιζε το αποθηκευμένο μήνυμα (σερί/στατιστικά να αναβοσβήνουν). */
  }, [applyLiveScoreDelayPayload, derivedClubDocumentId]);

  useEffect(() => {
    const screenIds = eventLiveScreenIdsKey
      ? eventLiveScreenIdsKey.split("|")
      : [];

    const nextKey = screenIds.slice().sort().join("|");
    if (!nextKey) {
      screenSocketKeysRef.current = "";
      setWsLiveSessions([]);
      return;
    }
    screenSocketKeysRef.current = nextKey;

    const wsUrl = normalizeWebSocketUrl(
      process.env.NEXT_PUBLIC_WS_ENDPOINT ||
        process.env.NEXT_PUBLIC_WS_URL ||
        "wss://ws.billiardtoday.com/ws",
    );

    const sockets = screenIds.map((screenId) => {
      const params = new URLSearchParams();
      if (WS_TOKEN) params.set("token", WS_TOKEN);
      params.set("screenId", screenId);

      const socketUrl = new URL(wsUrl.toString());
      socketUrl.search = params.toString();

      const socket = new WebSocket(socketUrl.toString());
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(
            String(event.data || "{}"),
          ) as WsTournamentPayload;
          if (applyLiveScoreDelayPayload(payload)) return;
          const baseSession =
            eventLiveSessionsRef.current.find(
              (entry) =>
                String(
                  entry.screenId || entry.screenIdentifier || "",
                ).trim() === screenId,
            ) ?? null;

          if (
            (payload.type === "SESSION_ASSIGNED" ||
              payload.type === "SESSION_UPDATED") &&
            payload.session &&
            typeof payload.session === "object"
          ) {
            const sessionObj = payload.session;
            const rawLifecycleStatus = String(
              sessionObj.sessionStatus ??
                sessionObj.status ??
                payload.type ??
                "",
            ).trim();
            const lifecycleScreenId = String(
              payload.screenIdentifier ??
                payload.screenId ??
                sessionObj.screenIdentifier ??
                baseSession?.screenIdentifier ??
                baseSession?.screenId ??
                "",
            ).trim();
            if (lifecycleScreenId !== screenId) return;

            const lifecycleSessionId = String(
              sessionObj.documentId ??
                payload.sessionId ??
                sessionObj.id ??
                baseSession?.documentId ??
                baseSession?.sessionId ??
                screenId,
            ).trim();
            const lifecycleStatus =
              rawLifecycleStatus === "SESSION_ASSIGNED" ||
              rawLifecycleStatus === "SESSION_UPDATED"
                ? (baseSession?.sessionStatus ?? null)
                : rawLifecycleStatus || baseSession?.sessionStatus || null;
            const lifecycleIsRunning =
              lifecycleStatus === "in_progress" ||
              Boolean(baseSession?.state?.isRunning);

            if (
              payload.ended === true ||
              lifecycleStatus === "finished" ||
              lifecycleStatus === "cancelled"
            ) {
              setWsLiveSessions((prev) =>
                prev.filter((entry) => {
                  const entryScreenId = String(
                    entry.screenId || entry.screenIdentifier || "",
                  ).trim();
                  const entrySessionId = String(
                    entry.sessionId || entry.documentId || entry.id || "",
                  ).trim();
                  return (
                    entryScreenId !== lifecycleScreenId &&
                    entrySessionId !== lifecycleSessionId
                  );
                }),
              );
            return;
          }

          const lifecycleSnapshotKey =
            lifecycleSessionId || lifecycleScreenId || screenId;
          recordSnapshot(lifecycleSnapshotKey, {
            innings: Math.max(
              Number(sessionObj.player1_innings ?? baseSession?.state?.inningsA ?? 0) || 0,
              Number(sessionObj.player2_innings ?? baseSession?.state?.inningsB ?? 0) || 0,
              1,
            ),
            player1Points:
              Number(sessionObj.player1_points ?? baseSession?.state?.scoreA ?? 0) || 0,
            player2Points:
              Number(sessionObj.player2_points ?? baseSession?.state?.scoreB ?? 0) || 0,
          });
          const lifecycleFallbackDetail =
            sessionDetailsRef.current.get(lifecycleSnapshotKey) ??
            resolveFallbackInningsDetail(lifecycleSnapshotKey);
          if (lifecycleFallbackDetail?.length) {
            sessionDetailsRef.current.set(
              lifecycleSnapshotKey,
              lifecycleFallbackDetail,
            );
          }

          setWsLiveSessions((prev) => {
            const next = mergeLiveSessions(
                [
                  {
                    id: lifecycleSessionId || lifecycleScreenId || screenId,
                    documentId:
                      (typeof sessionObj.documentId === "string" &&
                      sessionObj.documentId.trim().length > 0
                        ? sessionObj.documentId.trim()
                        : null) ||
                      baseSession?.documentId ||
                      lifecycleSessionId ||
                      lifecycleScreenId ||
                      screenId,
                    sessionId:
                      lifecycleSessionId ||
                      baseSession?.sessionId ||
                      lifecycleScreenId ||
                      screenId,
                    screenId: lifecycleScreenId || screenId,
                    screenIdentifier:
                      lifecycleScreenId ||
                      baseSession?.screenIdentifier ||
                      screenId,
                    liveVideos: normalizeLiveVideoEntries(
                      sessionObj.liveVideos ??
                        sessionObj.live_videos ??
                        sessionObj.youtubeVideoId ??
                        sessionObj.videoId ??
                        baseSession?.liveVideos ??
                        baseSession?.state?.liveVideos,
                    ),
                    updatedAt: new Date().toISOString(),
                    clubId: baseSession?.clubId ?? derivedClubDocumentId ?? null,
                    clubName: baseSession?.clubName ?? null,
                    clubCity: baseSession?.clubCity ?? null,
                    clubFederationName:
                      baseSession?.clubFederationName ?? null,
                    eventId:
                      typeof sessionObj.eventId === "string"
                        ? sessionObj.eventId
                        : baseSession?.eventId ?? null,
                    eventStageId:
                      typeof sessionObj.eventStageId === "string"
                        ? sessionObj.eventStageId
                        : baseSession?.eventStageId ?? null,
                    groupNumber:
                      typeof sessionObj.groupNumber === "number"
                        ? sessionObj.groupNumber
                        : typeof sessionObj.groupNumber === "string"
                          ? Number(sessionObj.groupNumber)
                          : baseSession?.groupNumber ?? null,
                    player1DocumentId:
                      typeof sessionObj.player1DocumentId === "string"
                        ? sessionObj.player1DocumentId
                        : baseSession?.player1DocumentId ?? null,
                    player2DocumentId:
                      typeof sessionObj.player2DocumentId === "string"
                        ? sessionObj.player2DocumentId
                        : baseSession?.player2DocumentId ?? null,
                    player1Name:
                      resolveEventSessionPlayerName(
                        sessionObj,
                        "A",
                        baseSession?.player1Name ?? null,
                      ),
                    player2Name:
                      resolveEventSessionPlayerName(
                        sessionObj,
                        "B",
                        baseSession?.player2Name ?? null,
                      ),
                    sessionStatus: lifecycleStatus,
                    state: {
                      ...baseSession?.state,
                      scoreA:
                        Number(sessionObj.player1_points ?? baseSession?.state?.scoreA ?? 0) || 0,
                      scoreB:
                        Number(sessionObj.player2_points ?? baseSession?.state?.scoreB ?? 0) || 0,
                      inningsA:
                        Number(sessionObj.player1_innings ?? baseSession?.state?.inningsA ?? 0) || 0,
                      inningsB:
                        Number(sessionObj.player2_innings ?? baseSession?.state?.inningsB ?? 0) || 0,
                      inningsCount: Math.max(
                        Number(
                          sessionObj.player1_innings ??
                            baseSession?.state?.inningsA ??
                            0,
                        ) || 0,
                        Number(
                          sessionObj.player2_innings ??
                            baseSession?.state?.inningsB ??
                            0,
                        ) || 0,
                      ),
                      bestRunA:
                        Number(sessionObj.player1_high_run ?? baseSession?.state?.bestRunA ?? 0) || 0,
                      bestRunB:
                        Number(sessionObj.player2_high_run ?? baseSession?.state?.bestRunB ?? 0) || 0,
                      bestRun2A:
                        Number(sessionObj.player1_high_run_2 ?? baseSession?.state?.bestRun2A ?? 0) || 0,
                      bestRun2B:
                        Number(sessionObj.player2_high_run_2 ?? baseSession?.state?.bestRun2B ?? 0) || 0,
                      playerAName:
                        resolveEventSessionPlayerName(
                          sessionObj,
                          "A",
                          baseSession?.state?.playerAName ??
                            baseSession?.player1Name ??
                            "Player A",
                        ) ?? "Player A",
                      playerBName:
                        resolveEventSessionPlayerName(
                          sessionObj,
                          "B",
                          baseSession?.state?.playerBName ??
                            baseSession?.player2Name ??
                            "Player B",
                        ) ?? "Player B",
                      playerACountry:
                        typeof sessionObj.state?.playerACountry === "string"
                          ? sessionObj.state.playerACountry
                          : typeof sessionObj.player1Country === "string"
                          ? sessionObj.player1Country
                          : baseSession?.state?.playerACountry ?? null,
                      playerBCountry:
                        typeof sessionObj.state?.playerBCountry === "string"
                          ? sessionObj.state.playerBCountry
                          : typeof sessionObj.player2Country === "string"
                          ? sessionObj.player2Country
                          : baseSession?.state?.playerBCountry ?? null,
                      playerAPhotoUrl:
                        typeof sessionObj.state?.playerAPhotoUrl === "string"
                          ? sessionObj.state.playerAPhotoUrl
                          : typeof sessionObj.player1PhotoUrl === "string"
                          ? sessionObj.player1PhotoUrl
                          : shouldReusePlayerPhoto(
                              resolveEventSessionPlayerName(
                                sessionObj,
                                "A",
                                baseSession?.state?.playerAName ??
                                  baseSession?.player1Name ??
                                  null,
                              ),
                              baseSession?.state?.playerAName ??
                                baseSession?.player1Name ??
                                null,
                            )
                          ? baseSession?.state?.playerAPhotoUrl ?? null
                          : null,
                      playerAPhotoMainUrl:
                        typeof sessionObj.state?.playerAPhotoMainUrl === "string"
                          ? sessionObj.state.playerAPhotoMainUrl
                          : typeof sessionObj.player1PhotoMainUrl === "string"
                          ? sessionObj.player1PhotoMainUrl
                          : shouldReusePlayerPhoto(
                              resolveEventSessionPlayerName(
                                sessionObj,
                                "A",
                                baseSession?.state?.playerAName ??
                                  baseSession?.player1Name ??
                                  null,
                              ),
                              baseSession?.state?.playerAName ??
                                baseSession?.player1Name ??
                                null,
                            )
                          ? baseSession?.state?.playerAPhotoMainUrl ?? null
                          : null,
                      playerBPhotoUrl:
                        typeof sessionObj.state?.playerBPhotoUrl === "string"
                          ? sessionObj.state.playerBPhotoUrl
                          : typeof sessionObj.player2PhotoUrl === "string"
                          ? sessionObj.player2PhotoUrl
                          : shouldReusePlayerPhoto(
                              resolveEventSessionPlayerName(
                                sessionObj,
                                "B",
                                baseSession?.state?.playerBName ??
                                  baseSession?.player2Name ??
                                  null,
                              ),
                              baseSession?.state?.playerBName ??
                                baseSession?.player2Name ??
                                null,
                            )
                          ? baseSession?.state?.playerBPhotoUrl ?? null
                          : null,
                      playerBPhotoMainUrl:
                        typeof sessionObj.state?.playerBPhotoMainUrl === "string"
                          ? sessionObj.state.playerBPhotoMainUrl
                          : typeof sessionObj.player2PhotoMainUrl === "string"
                          ? sessionObj.player2PhotoMainUrl
                          : shouldReusePlayerPhoto(
                              resolveEventSessionPlayerName(
                                sessionObj,
                                "B",
                                baseSession?.state?.playerBName ??
                                  baseSession?.player2Name ??
                                  null,
                              ),
                              baseSession?.state?.playerBName ??
                                baseSession?.player2Name ??
                                null,
                            )
                          ? baseSession?.state?.playerBPhotoMainUrl ?? null
                          : null,
                      progress:
                        Number(sessionObj.progress ?? baseSession?.state?.progress ?? 0) || 0,
                      /* Εικονική οθόνη desk: δεν έχει ρολόι βολών. Με το 40 (default των
                         φυσικών οθονών) η μπάρα χρόνου πεταγόταν σε κάθε SESSION_UPDATED
                         και εξαφανιζόταν στο επόμενο score:update — «αναβοσβήνει». */
                      /* Το 40 είναι default ΦΥΣΙΚΗΣ οθόνης. Το desk στέλνει το δικό του
                         `totalBlocks` (0 = κλειστό)· αν δεν έχει σταλεί, 0 = χωρίς μπάρα. */
                      totalBlocks:
                        Number(sessionObj.totalBlocks ?? baseSession?.state?.totalBlocks ?? 0) || 0,
                      isRunning: lifecycleIsRunning,
                      timeoutsA:
                        Number(
                          sessionObj.player1_timeouts_used ??
                            sessionObj.timeoutsA ??
                            baseSession?.state?.timeoutsA ??
                            0,
                        ) || 0,
                      timeoutsB:
                        Number(
                          sessionObj.player2_timeouts_used ??
                            sessionObj.timeoutsB ??
                            baseSession?.state?.timeoutsB ??
                            0,
                        ) || 0,
                      /* 0 = «δεν κρατούνται timeouts» (desk) — όχι 3, αλλιώς γεμίζει μπαλάκια. */
                      maxTimeoutsA:
                        Number(
                          sessionObj.player1_max_timeouts ??
                            sessionObj.maxTimeoutsA ??
                            baseSession?.state?.maxTimeoutsA ??
                            0,
                        ) || 0,
                      maxTimeoutsB:
                        Number(
                          sessionObj.player2_max_timeouts ??
                            sessionObj.maxTimeoutsB ??
                            baseSession?.state?.maxTimeoutsB ??
                            0,
                        ) || 0,
                      avgFormattedA:
                        typeof sessionObj.player1_avg_formatted === "string"
                          ? sessionObj.player1_avg_formatted
                          : typeof sessionObj.player1AvgFormatted === "string"
                            ? sessionObj.player1AvgFormatted
                            : baseSession?.state?.avgFormattedA,
                      avgFormattedB:
                        typeof sessionObj.player2_avg_formatted === "string"
                          ? sessionObj.player2_avg_formatted
                          : typeof sessionObj.player2AvgFormatted === "string"
                            ? sessionObj.player2AvgFormatted
                            : baseSession?.state?.avgFormattedB,
                      accPercentA:
                        typeof sessionObj.player1_acc_percent === "number"
                          ? sessionObj.player1_acc_percent
                          : typeof sessionObj.player1AccPercent === "number"
                            ? sessionObj.player1AccPercent
                            : baseSession?.state?.accPercentA,
                      accPercentB:
                        typeof sessionObj.player2_acc_percent === "number"
                          ? sessionObj.player2_acc_percent
                          : typeof sessionObj.player2AccPercent === "number"
                            ? sessionObj.player2AccPercent
                            : baseSession?.state?.accPercentB,
                      playerATimeSeconds:
                        typeof sessionObj.player1_time_seconds === "number"
                          ? sessionObj.player1_time_seconds
                          : typeof sessionObj.player1TimeSeconds === "number"
                            ? sessionObj.player1TimeSeconds
                            : baseSession?.state?.playerATimeSeconds,
                      playerBTimeSeconds:
                        typeof sessionObj.player2_time_seconds === "number"
                          ? sessionObj.player2_time_seconds
                          : typeof sessionObj.player2TimeSeconds === "number"
                            ? sessionObj.player2TimeSeconds
                            : baseSession?.state?.playerBTimeSeconds,
                      secondsPerInningA:
                        typeof sessionObj.player1_seconds_per_inning === "number"
                          ? sessionObj.player1_seconds_per_inning
                          : typeof sessionObj.player1SecondsPerInning === "number"
                            ? sessionObj.player1SecondsPerInning
                            : baseSession?.state?.secondsPerInningA,
                      secondsPerInningB:
                        typeof sessionObj.player2_seconds_per_inning === "number"
                          ? sessionObj.player2_seconds_per_inning
                          : typeof sessionObj.player2SecondsPerInning === "number"
                            ? sessionObj.player2SecondsPerInning
                            : baseSession?.state?.secondsPerInningB,
                      targetPointsA:
                        typeof sessionObj.targetPointsP1 === "number"
                          ? sessionObj.targetPointsP1
                          : typeof sessionObj.target_points_p1 === "number"
                            ? sessionObj.target_points_p1
                            : typeof sessionObj.targetPoints === "number"
                              ? sessionObj.targetPoints
                              : typeof sessionObj.target_points === "number"
                                ? sessionObj.target_points
                            : baseSession?.state?.targetPointsA ?? null,
                      targetPointsB:
                        typeof sessionObj.targetPointsP2 === "number"
                          ? sessionObj.targetPointsP2
                          : typeof sessionObj.target_points_p2 === "number"
                            ? sessionObj.target_points_p2
                            : typeof sessionObj.targetPoints === "number"
                              ? sessionObj.targetPoints
                              : typeof sessionObj.target_points === "number"
                                ? sessionObj.target_points
                            : baseSession?.state?.targetPointsB ?? null,
                      gameDurationSeconds:
                        typeof sessionObj.gameDurationSeconds === "number"
                          ? sessionObj.gameDurationSeconds
                          : baseSession?.state?.gameDurationSeconds,
                      inningsDetail:
                        baseSession?.state?.inningsDetail ??
                        lifecycleFallbackDetail,
                      tournamentName:
                        typeof sessionObj.eventTitle === "string"
                          ? sessionObj.eventTitle
                          : baseSession?.state?.tournamentName ?? null,
                      stageName:
                        typeof sessionObj.stageTitle === "string"
                          ? sessionObj.stageTitle
                          : baseSession?.state?.stageName ?? null,
                      groupName:
                        typeof sessionObj.groupLabel === "string"
                          ? sessionObj.groupLabel
                          : baseSession?.state?.groupName ?? null,
                      tableName:
                        typeof sessionObj.tableNumber === "string"
                          ? sessionObj.tableNumber
                          : baseSession?.state?.tableName ?? null,
                    },
                  },
                ],
                prev,
              );

              return next.sort((a, b) =>
                (b.updatedAt || "").localeCompare(a.updatedAt || ""),
              );
            });
            return;
          }

          if (payload.type !== "score:update") return;
          if (String(payload.screenId || "").trim() !== screenId) return;
          if (payload.ended === true) {
            setWsLiveSessions((prev) =>
              prev.filter((entry) => {
                const entryScreenId = String(
                  entry.screenId || entry.screenIdentifier || "",
                ).trim();
                const entrySessionId = String(
                  entry.sessionId || entry.documentId || entry.id || "",
                ).trim();
                const payloadSessionId = String(payload.sessionId || "").trim();
                return (
                  entryScreenId !== screenId &&
                  entrySessionId !== payloadSessionId
                );
              }),
            );
            return;
          }

          const players = Array.isArray(payload.players) ? payload.players : [];
          const playerA = players[0] ?? {};
          const playerB = players[1] ?? {};
          const scoreUpdateIsRunning =
            Boolean(payload.isRunning) ||
            baseSession?.sessionStatus === "in_progress" ||
            Boolean(baseSession?.state?.isRunning);
          const sessionId = String(
            payload.sessionId ??
              baseSession?.sessionId ??
              baseSession?.documentId ??
              screenId,
          ).trim();
          const current: "A" | "B" | undefined =
            payload.current ??
            (payload.activePlayer === 1
              ? "A"
              : payload.activePlayer === 2
                ? "B"
                : undefined);

          const scoreUpdateSnapshotKey = sessionId || screenId;
          recordSnapshot(scoreUpdateSnapshotKey, {
            innings: Math.max(
              Number(playerA.innings ?? 0) || 0,
              Number(playerB.innings ?? 0) || 0,
              1,
            ),
            player1Points: Number(playerA.points ?? 0) || 0,
            player2Points: Number(playerB.points ?? 0) || 0,
          });
          const scoreUpdateFallbackDetail =
            sessionDetailsRef.current.get(scoreUpdateSnapshotKey) ??
            resolveFallbackInningsDetail(scoreUpdateSnapshotKey);
          if (scoreUpdateFallbackDetail?.length) {
            sessionDetailsRef.current.set(
              scoreUpdateSnapshotKey,
              scoreUpdateFallbackDetail,
            );
          }
          const scoreUpdateDetail =
            (Array.isArray(payload.inningsDetail)
              ? (payload.inningsDetail as InningDetailEntry[])
              : undefined) ??
            scoreUpdateFallbackDetail;

          setWsLiveSessions((prev) => {
            const next = mergeLiveSessions(
              [
                {
                  id: sessionId || screenId,
                  documentId:
                    baseSession?.documentId || sessionId || screenId,
                  sessionId:
                    baseSession?.sessionId || sessionId || screenId,
                  screenId,
                  screenIdentifier:
                    baseSession?.screenIdentifier || screenId,
                  liveVideos: normalizeLiveVideoEntries(
                    payload.session?.liveVideos ??
                      payload.session?.live_videos ??
                      payload.session?.youtubeVideoId ??
                      payload.session?.videoId ??
                      baseSession?.liveVideos ??
                      baseSession?.state?.liveVideos,
                  ),
                  updatedAt:
                    typeof payload.ts === "number" &&
                    Number.isFinite(payload.ts)
                      ? new Date(payload.ts).toISOString()
                      : new Date().toISOString(),
                  clubId: baseSession?.clubId ?? derivedClubDocumentId ?? null,
                  clubName: baseSession?.clubName ?? null,
                  clubCity: baseSession?.clubCity ?? null,
                  clubFederationName:
                    baseSession?.clubFederationName ?? null,
                  eventId: baseSession?.eventId ?? null,
                  eventStageId: baseSession?.eventStageId ?? null,
                  groupNumber: baseSession?.groupNumber ?? null,
                  player1DocumentId: baseSession?.player1DocumentId ?? null,
                  player2DocumentId: baseSession?.player2DocumentId ?? null,
                  player1Name: baseSession?.player1Name ?? null,
                  player2Name: baseSession?.player2Name ?? null,
                  sessionStatus: scoreUpdateIsRunning
                    ? "in_progress"
                    : (baseSession?.sessionStatus ?? "pending"),
                  state: {
                    ...baseSession?.state,
                    scoreA: Number(playerA.points ?? 0) || 0,
                    scoreB: Number(playerB.points ?? 0) || 0,
                    runA: Number(playerA.run ?? 0) || 0,
                    runB: Number(playerB.run ?? 0) || 0,
                    liveRunA:
                      Number(playerA.liveRun ?? playerA.run ?? 0) || 0,
                    liveRunB:
                      Number(playerB.liveRun ?? playerB.run ?? 0) || 0,
                    inningsA: Number(playerA.innings ?? 0) || 0,
                    inningsB: Number(playerB.innings ?? 0) || 0,
                    inningsCount: Math.max(
                      Number(playerA.innings ?? 0) || 0,
                      Number(playerB.innings ?? 0) || 0,
                    ),
                    bestRunA: Number(playerA.hr ?? 0) || 0,
                    bestRunB: Number(playerB.hr ?? 0) || 0,
                    bestRun2A:
                      Number(
                        playerA.hr2 ??
                          deriveSecondHighRunFromInnings(scoreUpdateDetail, "A") ??
                          0,
                      ) || 0,
                    bestRun2B:
                      Number(
                        playerB.hr2 ??
                          deriveSecondHighRunFromInnings(scoreUpdateDetail, "B") ??
                          0,
                      ) || 0,
                    avgFormattedA:
                      typeof playerA.avgFormatted === "string"
                        ? playerA.avgFormatted
                        : baseSession?.state?.avgFormattedA,
                    avgFormattedB:
                      typeof playerB.avgFormatted === "string"
                        ? playerB.avgFormatted
                        : baseSession?.state?.avgFormattedB,
                    accPercentA:
                      typeof playerA.accPercent === "number"
                        ? playerA.accPercent
                        : baseSession?.state?.accPercentA,
                    accPercentB:
                      typeof playerB.accPercent === "number"
                        ? playerB.accPercent
                        : baseSession?.state?.accPercentB,
                    playerATimeSeconds:
                      typeof playerA.playerTimeSeconds === "number"
                        ? playerA.playerTimeSeconds
                        : baseSession?.state?.playerATimeSeconds,
                    playerBTimeSeconds:
                      typeof playerB.playerTimeSeconds === "number"
                        ? playerB.playerTimeSeconds
                        : baseSession?.state?.playerBTimeSeconds,
                    secondsPerInningA:
                      typeof playerA.secondsPerInning === "number"
                        ? playerA.secondsPerInning
                        : baseSession?.state?.secondsPerInningA,
                    secondsPerInningB:
                      typeof playerB.secondsPerInning === "number"
                        ? playerB.secondsPerInning
                        : baseSession?.state?.secondsPerInningB,
                    playerAName:
                      typeof playerA.name === "string" &&
                      !isPlaceholderPlayerName(playerA.name)
                        ? playerA.name
                        : baseSession?.state?.playerAName ??
                          baseSession?.player1Name ??
                          "Player A",
                    playerBName:
                      typeof playerB.name === "string" &&
                      !isPlaceholderPlayerName(playerB.name)
                        ? playerB.name
                        : baseSession?.state?.playerBName ??
                          baseSession?.player2Name ??
                          "Player B",
                    playerACountry:
                      typeof playerA.country === "string"
                        ? playerA.country
                        : baseSession?.state?.playerACountry ??
                          null,
                    playerBCountry:
                      typeof playerB.country === "string"
                        ? playerB.country
                        : baseSession?.state?.playerBCountry ??
                          null,
                    playerAPhotoUrl:
                      typeof playerA.photoUrl === "string"
                        ? playerA.photoUrl
                        : typeof playerA.photo === "string"
                          ? playerA.photo
                          : typeof playerA.avatarUrl === "string"
                            ? playerA.avatarUrl
                            : typeof playerA.imageUrl === "string"
                              ? playerA.imageUrl
                              : baseSession?.state?.playerAPhotoUrl ?? null,
                    playerBPhotoUrl:
                      typeof playerB.photoUrl === "string"
                        ? playerB.photoUrl
                        : typeof playerB.photo === "string"
                          ? playerB.photo
                          : typeof playerB.avatarUrl === "string"
                            ? playerB.avatarUrl
                            : typeof playerB.imageUrl === "string"
                              ? playerB.imageUrl
                              : baseSession?.state?.playerBPhotoUrl ?? null,
                    playerAPhotoMainUrl:
                      typeof playerA.photoMainUrl === "string"
                        ? playerA.photoMainUrl
                        : typeof playerA.photo_main === "string"
                          ? playerA.photo_main
                          : baseSession?.state?.playerAPhotoMainUrl ?? null,
                    playerBPhotoMainUrl:
                      typeof playerB.photoMainUrl === "string"
                        ? playerB.photoMainUrl
                        : typeof playerB.photo_main === "string"
                          ? playerB.photo_main
                          : baseSession?.state?.playerBPhotoMainUrl ?? null,
                    progress: Number(payload.progress ?? 0) || 0,
                    /* Ό,τι στέλνει η πηγή: το desk δίνει totalBlocks μόνο όταν ανάψει
                       το χρονόμετρο (0 = κρυφό)· οι φυσικές οθόνες 40 όπως πριν. */
                    totalBlocks: /^DESK-/i.test(screenId)
                      ? Number(payload.totalBlocks ?? 0) || 0
                      : Number(payload.totalBlocks ?? baseSession?.state?.totalBlocks ?? 40) || 40,
                    isRunning: scoreUpdateIsRunning,
                    timeoutsA:
                      Number(
                        playerA.timeoutsUsed ??
                          playerA.timeouts ??
                          baseSession?.state?.timeoutsA ??
                          0,
                      ) || 0,
                    timeoutsB:
                      Number(
                        playerB.timeoutsUsed ??
                          playerB.timeouts ??
                          baseSession?.state?.timeoutsB ??
                          0,
                      ) || 0,
                    /* Το desk στέλνει maxTimeouts 0 όταν είναι κρυμμένα → κανένα μπαλάκι. */
                    maxTimeoutsA:
                      Number(
                        playerA.maxTimeouts ??
                          baseSession?.state?.maxTimeoutsA ??
                          0,
                      ) || 0,
                    maxTimeoutsB:
                      Number(
                        playerB.maxTimeouts ??
                          baseSession?.state?.maxTimeoutsB ??
                          0,
                      ) || 0,
                    targetPointsA:
                      typeof playerA.targetPoints === "number"
                        ? playerA.targetPoints
                        : typeof playerA.target_points === "number"
                          ? playerA.target_points
                          : typeof payload.targetPointsP1 === "number"
                            ? payload.targetPointsP1
                            : typeof payload.targetPoints === "number"
                              ? payload.targetPoints
                              : baseSession?.state?.targetPointsA ?? null,
                    targetPointsB:
                      typeof playerB.targetPoints === "number"
                        ? playerB.targetPoints
                        : typeof playerB.target_points === "number"
                          ? playerB.target_points
                          : typeof payload.targetPointsP2 === "number"
                            ? payload.targetPointsP2
                            : typeof payload.targetPoints === "number"
                              ? payload.targetPoints
                              : baseSession?.state?.targetPointsB ?? null,
                    gameDurationSeconds:
                      typeof payload.gameDurationSeconds === "number"
                        ? payload.gameDurationSeconds
                        : baseSession?.state?.gameDurationSeconds,
                    inningsDetail:
                      scoreUpdateDetail ??
                      baseSession?.state?.inningsDetail,
                    current,
                  },
                },
              ],
              prev,
            );

            return next.sort((a, b) =>
              (b.updatedAt || "").localeCompare(a.updatedAt || ""),
            );
          });
        } catch {
          // ignore malformed payloads
        }
      };

      return socket;
    });

    return () => {
      sockets.forEach((socket) => socket.close());
    };
    /* Μόνο το κλειδί των οθονών: όχι το 10″ poll (βλ. παραπάνω). */
  }, [applyLiveScoreDelayPayload, derivedClubDocumentId, eventLiveScreenIdsKey]);

  useEffect(() => {
    if (activeView !== "live" || !highlightedLiveSessionId) return;
    const target = document.getElementById(
      `tournament-live-session-${highlightedLiveSessionId}`,
    );
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [activeView, highlightedLiveSessionId, eventLiveSessions]);

  const tournamentLiveScreens = useMemo(
    () =>
      liveScreensData
        .filter((item) => item.tournamentId === summary.documentId)
        .flatMap((item) => item.liveScreens ?? []),
    [liveScreensData, summary.documentId],
  );
  const activeLiveScreens = useMemo(
    () => tournamentLiveScreens.filter((screen) => screen.isActive),
    [tournamentLiveScreens],
  );
  const allowedEventPairKeys = useMemo(() => {
    const keys = new Set<string>();
    const stagesArray = toRelationArray(eventData?.data?.event_stages);

    stagesArray.forEach((stage, index) => {
      const normalizedStage = normalizeEntity<any>(stage, `live-stage-${index}`);
      const groupsRaw = toRelationArray(normalizedStage.groups);
      const normalizedGroups = groupsRaw.map((group, groupIndex) =>
        normalizeGroup(group, `${normalizedStage.id}-live-group-${groupIndex}`),
      );

      buildStageMatchGroups(normalizedGroups).forEach((group) => {
        group.matches.forEach((match) => {
          const documentPairKey = buildPairKey(
            match.top.player.documentId,
            match.bottom.player.documentId,
          );
          if (documentPairKey) keys.add(`doc:${documentPairKey}`);

          const namePairKey = buildPairKey(
            normalizeNameForMatch(
              match.top.player.nativeName ?? match.top.player.name,
            ),
            normalizeNameForMatch(
              match.bottom.player.nativeName ?? match.bottom.player.name,
            ),
          );
          if (namePairKey) keys.add(`name:${namePairKey}`);
        });
      });
    });

    return keys;
  }, [eventData]);
  const allowedEventSessionKeys = useMemo(() => {
    const keys = new Set<string>();
    eventLiveSessions.forEach((session) => {
      [
        session.documentId,
        session.sessionId,
        session.id,
        session.screenId,
        session.screenIdentifier,
      ]
        .map((value) => String(value || "").trim())
        .filter((value) => value.length > 0)
        .forEach((value) => keys.add(value));
    });
    return keys;
  }, [eventLiveSessions]);
  const filteredWsLiveSessions = useMemo(() => {
    if (eventLiveSessions.length === 0 || allowedEventSessionKeys.size === 0) {
      return [];
    }
    return wsLiveSessions.filter((session) =>
      [
        session.documentId,
        session.sessionId,
        session.id,
        session.screenId,
        session.screenIdentifier,
      ]
        .map((value) => String(value || "").trim())
        .some((value) => value.length > 0 && allowedEventSessionKeys.has(value)),
    );
  }, [allowedEventSessionKeys, eventLiveSessions.length, wsLiveSessions]);
  /*
   * Οι συνεδρίες έρχονται ΗΔΗ φιλτραρισμένες ανά διοργάνωση από το API
   * (/api/tournaments/:id/live-sessions), άρα δεν ξαναφιλτράρονται με ζεύγος
   * ονομάτων: μια μικρή διαφορά στο όνομα του παίκτη (π.χ. «Διονυσης» έναντι
   * «Διονυσιος Παναγιωτης») έκρυβε τελείως έναν ζωντανό αγώνα.
   */
  const filteredEventLiveSessions = useMemo(() => eventLiveSessions, [eventLiveSessions]);
  const filteredWsLiveSessionsByPair = useMemo(() => {
    const identity = (session: EventLiveSession) =>
      [
        session.documentId,
        session.sessionId,
        session.id,
        session.screenId,
        session.screenIdentifier,
      ]
        .map((value) => String(value || "").trim())
        .some((value) => value.length > 0 && allowedEventSessionKeys.has(value));
    /* Πρώτα με ταυτότητα (ίδια συνεδρία με το API) — τα ονόματα μπορεί να διαφέρουν λίγο. */
    const byIdentity = filteredWsLiveSessions.filter(identity);
    if (byIdentity.length > 0) return byIdentity;
    if (allowedEventPairKeys.size === 0) return filteredWsLiveSessions;
    return filteredWsLiveSessions.filter((session) =>
      Array.from(buildSessionPairKeys(session)).some((key) =>
        allowedEventPairKeys.has(key),
      ),
    );
  }, [allowedEventPairKeys, allowedEventSessionKeys, filteredWsLiveSessions]);
  const mergedEventLiveSessions = useMemo(
    () =>
      mergeLiveSessions(
        filteredWsLiveSessionsByPair,
        filteredEventLiveSessions,
        { sessionStrict: true },
      ),
    [filteredEventLiveSessions, filteredWsLiveSessionsByPair],
  );

  useEffect(() => {
    mergedEventLiveSessionsRef.current = mergedEventLiveSessions;
  }, [mergedEventLiveSessions]);

  /*
   * Καθάρισμα παλιών ζωντανών μηνυμάτων: το relay κρατά το τελευταίο μήνυμα ανά
   * οθόνη, άρα με το που ανοίγει νέος αγώνας στο ίδιο τραπέζι φτάνει μήνυμα της
   * ΣΒΗΣΜΕΝΗΣ session (πριν προλάβει να φορτώσει το API). Μόλις το API ξέρει τη
   * σωστή session για την οθόνη, το παλιό στοιχείο φεύγει.
   */
  useEffect(() => {
    if (eventLiveSessions.length === 0) return;
    setWsLiveSessions((prev) => {
      const next = prev.filter((entry) => {
        const screen = String(entry.screenIdentifier ?? entry.screenId ?? "").trim();
        if (!/^DESK-/i.test(screen)) return true;
        const apiSession = eventLiveSessions.find(
          (item) =>
            String(item.screenIdentifier ?? item.screenId ?? "").trim() === screen,
        );
        if (!apiSession) return true;
        const apiId = String(apiSession.sessionId ?? apiSession.documentId ?? "").trim();
        const entryId = String(entry.sessionId ?? entry.documentId ?? "").trim();
        if (!apiId || !entryId) return true;
        return apiId === entryId;
      });
      return next.length === prev.length ? prev : next;
    });
  }, [eventLiveSessions]);

  useEffect(() => {
    const now = Date.now();
    const cutoff = now - LIVE_SCORE_DELAY_HISTORY_MS;
    const seen = new Set<string>();

    mergedEventLiveSessions.forEach((session) => {
      const key = getEventLiveSessionKey(session);
      if (!key) return;
      seen.add(key);
      const history = eventLiveDelayHistoryRef.current.get(key) ?? [];
      const next = [
        ...history.filter((entry) => entry.at >= cutoff),
        { at: now, session: cloneEventLiveSession(session) },
      ];
      eventLiveDelayHistoryRef.current.set(key, next.slice(-500));
    });

    Array.from(eventLiveDelayHistoryRef.current.keys()).forEach((key) => {
      if (!seen.has(key)) eventLiveDelayHistoryRef.current.delete(key);
    });
  }, [mergedEventLiveSessions]);

  useEffect(() => {
    const buildDisplaySessions = () => {
      const now = Date.now();
      return mergedEventLiveSessionsRef.current.map((session) => {
        const screenId = String(
          session.screenIdentifier || session.screenId || "",
        ).trim();
        const delaySeconds = screenId
          ? liveScoreDelayByScreenIdRef.current[screenId] ?? 0
          : 0;
        if (!delaySeconds) return session;

        const history =
          eventLiveDelayHistoryRef.current.get(getEventLiveSessionKey(session)) ??
          [];
        if (!history.length) return session;

        const targetAt = now - delaySeconds * 1000;
        const delayed =
          [...history].reverse().find((entry) => entry.at <= targetAt) ??
          history[0];
        return delayed
          ? mergeDelayedEventLiveSession(session, delayed.session)
          : session;
      });
    };

    setDisplayEventLiveSessions(buildDisplaySessions());
    const interval = window.setInterval(() => {
      setDisplayEventLiveSessions(buildDisplaySessions());
    }, 500);
    return () => window.clearInterval(interval);
  }, [mergedEventLiveSessions, liveScoreDelayByScreenId]);

  const presentedEventLiveSessions =
    displayEventLiveSessions.length === mergedEventLiveSessions.length
      ? displayEventLiveSessions
      : mergedEventLiveSessions;

  const apiPhotoFallbackBySessionId = useMemo(() => {
    const map = new Map<
      string,
      {
        playerAName: string | null;
        playerBName: string | null;
        playerAPhotoUrl: string | null;
        playerAPhotoMainUrl: string | null;
        playerBPhotoUrl: string | null;
        playerBPhotoMainUrl: string | null;
      }
    >();
    eventLiveSessions.forEach((session) => {
      const key = String(
        session.sessionId ||
          session.documentId ||
          session.screenIdentifier ||
          session.screenId ||
          session.id ||
          "",
      ).trim();
      if (!key) return;
      map.set(key, {
        playerAName:
          typeof session.state?.playerAName === "string"
            ? session.state.playerAName
            : session.player1Name ?? null,
        playerBName:
          typeof session.state?.playerBName === "string"
            ? session.state.playerBName
            : session.player2Name ?? null,
        playerAPhotoUrl: session.state?.playerAPhotoUrl ?? null,
        playerAPhotoMainUrl: session.state?.playerAPhotoMainUrl ?? null,
        playerBPhotoUrl: session.state?.playerBPhotoUrl ?? null,
        playerBPhotoMainUrl: session.state?.playerBPhotoMainUrl ?? null,
      });
    });
    return map;
  }, [eventLiveSessions]);

  const resolveSessionMatchedPhotoValue = useCallback(
    (
      preferred: string | null | undefined,
      fallback: string | null | undefined,
      currentPlayerName: string | null | undefined,
      fallbackPlayerName: string | null | undefined,
    ) => {
      if (typeof preferred === "string" && preferred.trim()) {
        return resolvePreferredPhotoValue(preferred);
      }
      if (
        normalizeNameForMatch(currentPlayerName) &&
        normalizeNameForMatch(currentPlayerName) ===
          normalizeNameForMatch(fallbackPlayerName)
      ) {
        return resolvePreferredPhotoValue(fallback);
      }
      return null;
    },
    [],
  );

  const buildHighlightItem = useCallback(
    (session: {
      id?: string | number | null;
      sessionId?: string | null;
      documentId?: string | null;
      screenId?: string | null;
      screenIdentifier?: string | null;
      updatedAt?: string | null;
      clubId?: string | number | null;
      clubName?: string | null;
      clubCity?: string | null;
      clubFederationName?: string | null;
      state?: Record<string, any> | null;
    }): LiveScoreItem => {
      const key = String(
        session.sessionId ||
          session.documentId ||
          session.screenIdentifier ||
          session.screenId ||
          session.id ||
          "",
      ).trim();
      const photoFallback = key
        ? apiPhotoFallbackBySessionId.get(key) ?? null
        : null;
      const state = (session.state ?? {}) as Record<string, any>;

      return {
        id: session.id ?? key,
        sessionId: String(session.sessionId ?? key),
        screenId: session.screenId ?? undefined,
        updatedAt: session.updatedAt ?? undefined,
        clubId: session.clubId ?? undefined,
        clubName: session.clubName ?? undefined,
        clubCity: session.clubCity ?? undefined,
        clubFederationName: session.clubFederationName ?? undefined,
        state: {
          ...state,
          playerAPhotoUrl: resolveSessionMatchedPhotoValue(
            state.playerAPhotoUrl,
            photoFallback?.playerAPhotoUrl,
            state.playerAName,
            photoFallback?.playerAName,
          ),
          playerAPhotoMainUrl: resolveSessionMatchedPhotoValue(
            state.playerAPhotoMainUrl,
            photoFallback?.playerAPhotoMainUrl,
            state.playerAName,
            photoFallback?.playerAName,
          ),
          playerBPhotoUrl: resolveSessionMatchedPhotoValue(
            state.playerBPhotoUrl,
            photoFallback?.playerBPhotoUrl,
            state.playerBName,
            photoFallback?.playerBName,
          ),
          playerBPhotoMainUrl: resolveSessionMatchedPhotoValue(
            state.playerBPhotoMainUrl,
            photoFallback?.playerBPhotoMainUrl,
            state.playerBName,
            photoFallback?.playerBName,
          ),
        } as any,
      };
    },
    [apiPhotoFallbackBySessionId, resolveSessionMatchedPhotoValue],
  );

  const getHighlightItemSignature = useCallback((item: LiveScoreItem | null) => {
    if (!item) return null;
    const state = (item.state ?? {}) as Record<string, any>;
    return JSON.stringify({
      sessionId: item.sessionId ?? null,
      screenId: item.screenId ?? null,
      updatedAt: item.updatedAt ?? null,
      scoreA: state.scoreA ?? null,
      scoreB: state.scoreB ?? null,
      runA: state.runA ?? null,
      runB: state.runB ?? null,
      liveRunA: state.liveRunA ?? null,
      liveRunB: state.liveRunB ?? null,
      inningsA: state.inningsA ?? null,
      inningsB: state.inningsB ?? null,
      inningsCount: state.inningsCount ?? null,
      current: state.current ?? null,
      playerAPhotoUrl: state.playerAPhotoUrl ?? null,
      playerAPhotoMainUrl: state.playerAPhotoMainUrl ?? null,
      playerBPhotoUrl: state.playerBPhotoUrl ?? null,
      playerBPhotoMainUrl: state.playerBPhotoMainUrl ?? null,
      bestRunA: state.bestRunA ?? null,
      bestRunB: state.bestRunB ?? null,
      avgFormattedA: state.avgFormattedA ?? null,
      avgFormattedB: state.avgFormattedB ?? null,
      accPercentA: state.accPercentA ?? null,
      accPercentB: state.accPercentB ?? null,
      secondsPerInningA: state.secondsPerInningA ?? null,
      secondsPerInningB: state.secondsPerInningB ?? null,
      playerATimeSeconds: state.playerATimeSeconds ?? null,
      playerBTimeSeconds: state.playerBTimeSeconds ?? null,
      targetPointsA: state.targetPointsA ?? null,
      targetPointsB: state.targetPointsB ?? null,
      gameDurationSeconds: state.gameDurationSeconds ?? null,
    });
  }, []);

  const eventStages = useMemo<NormalizedEventStage[]>(() => {
    if (!eventData?.data?.event_stages) return [];

    const stagesArray = toRelationArray(eventData.data.event_stages);

    return stagesArray
      .map((stage, index) => {
        const normalizedStage = normalizeEntity<any>(stage, `stage-${index}`);
        const groupsRaw = toRelationArray(normalizedStage.groups);
        const resultsRaw = toRelationArray(normalizedStage.results);

        return {
          id: normalizedStage.id,
          documentId: normalizedStage.documentId,
          title:
            typeof normalizedStage.title === "string"
              ? normalizedStage.title.trim()
              : "",
          startDate:
            typeof normalizedStage.start_date === "string"
              ? normalizedStage.start_date
              : null,
          endDate:
            typeof normalizedStage.end_date === "string"
              ? normalizedStage.end_date
              : null,
          order: toNumber(normalizedStage.order),
          isFinal: Boolean(normalizedStage.is_final),
          stageType:
            typeof normalizedStage.stage_type === "string"
              ? normalizedStage.stage_type.trim()
              : null,
          timetableConfig:
            normalizedStage.timetable_config &&
            typeof normalizedStage.timetable_config === "object"
              ? normalizedStage.timetable_config
              : null,
          groups: groupsRaw
            .map((group, groupIndex) =>
              normalizeGroup(
                group,
                `${normalizedStage.id}-group-${groupIndex}`,
              ),
            )
            .sort((a, b) => {
              if (a.number !== null && b.number !== null)
                return a.number - b.number;
              if (a.number !== null) return -1;
              if (b.number !== null) return 1;
              return a.id.localeCompare(b.id);
            }),
          results: resultsRaw.map((result, resultIndex) =>
            normalizeResult(
              result,
              `${normalizedStage.id}-result-${resultIndex}`,
            ),
          ),
        } satisfies NormalizedEventStage;
      })
      .sort((a, b) => {
        if (a.order !== null && b.order !== null) return a.order - b.order;
        if (a.order !== null) return -1;
        if (b.order !== null) return 1;
        return a.id.localeCompare(b.id);
      });
  }, [eventData]);

  const selectedStage = useMemo(
    () =>
      eventStages.find((stage) => stage.documentId === selectedStageDocumentId) ??
      eventStages[0] ??
      null,
    [eventStages, selectedStageDocumentId],
  );
  const selectedStageScheduleLabel = formatDateRange(
    selectedStage?.startDate ?? null,
    selectedStage?.endDate ?? null,
    browserLocale ?? undefined,
  );

  useEffect(() => {
    if (preferredStageFromQuery || userSelectedStageRef.current) {
      return;
    }

    // Προτεραιότητα στη φάση που έχει ΟΝΤΩΣ πρόγραμμα σήμερα (timetable slots). Η ημερομηνία
    // έναρξης/λήξης μιας φάσης μπορεί να καλύπτει τη σημερινή μέρα χωρίς να παίζεται τίποτα
    // σήμερα (π.χ. φάση 3 ημερών) — γι' αυτό κοιτάμε πρώτα το χρονοδιάγραμμα.
    const todayKey = getTodayDateKey();
    const todaySlotStageDocumentId = (() => {
      const slots = toRelationArray(eventData?.data?.timetable_slots);
      for (const slot of slots) {
        const normalized = slot as Record<string, unknown>;
        const dateValue =
          typeof normalized.date === "string"
            ? normalized.date
            : typeof normalized.date_time === "string"
              ? normalized.date_time
              : null;
        const slotDay = normalizeDateKey(dateValue);
        if (slotDay !== todayKey || normalized.is_visible === false) continue;
        const stageRelation = normalized.stage as
          | { documentId?: unknown }
          | null
          | undefined;
        const stageDocumentId =
          stageRelation && typeof stageRelation.documentId === "string"
            ? stageRelation.documentId
            : null;
        if (stageDocumentId) return stageDocumentId;
      }
      return null;
    })();

    const todayStage = todaySlotStageDocumentId
      ? eventStages.find(
          (stage) => stage.documentId === todaySlotStageDocumentId,
        ) ?? null
      : findStageForToday(eventStages);
    if (todayStage?.documentId && todayStage.documentId !== selectedStageDocumentId) {
      setSelectedStageDocumentId(todayStage.documentId);
    }
  }, [
    eventData,
    eventStages,
    preferredStageFromQuery,
    selectedStageDocumentId,
  ]);

  const handleKoRankingRoundChange = async (
    nextRound: KoRankingRound,
  ) => {
    setKoRankingRound(nextRound);
    if (selectedStage?.documentId) {
      await refreshStageStandings(
        selectedStage.documentId,
        getStageRankingRoundParam(selectedStage, nextRound),
      );
    }
  };

  useEffect(() => {
    if (
      activeView !== "tournament" ||
      tournamentPanelMode !== "stages" ||
      overviewMode !== "results" ||
      !selectedStage?.documentId ||
      (selectedStage.groups.length > 0 && hasAnyStageMatchPlayer(selectedStage))
    ) {
      return;
    }
    void refreshStageMatches(selectedStage.documentId);
  }, [
    activeView,
    overviewMode,
    refreshStageMatches,
    selectedStage?.documentId,
    selectedStage?.groups.length,
    tournamentPanelMode,
  ]);

  useEffect(() => {
    if (
      activeView !== "tournament" ||
      tournamentPanelMode !== "stages" ||
      overviewMode !== "ranks" ||
      !selectedStage?.documentId
    ) {
      return;
    }
    void refreshStageStandings(
      selectedStage.documentId,
      getStageRankingRoundParam(selectedStage, koRankingRound),
    );
  }, [
    activeView,
    koRankingRound,
    overviewMode,
    refreshStageStandings,
    selectedStage?.documentId,
    tournamentPanelMode,
  ]);

  const stageLabelModeByDocumentId = useMemo(() => {
    const map = new Map<string, GroupLabelMode>();
    eventStages.forEach((stage) => {
      map.set(
        stage.documentId,
        resolveGroupLabelMode(stage.timetableConfig ?? null),
      );
    });
    return map;
  }, [eventStages]);

  const timetableTrainingPlayers = useMemo(() => {
    const byId = new Map<string, { name: string; country: string | null }>();
    eventStages.forEach((stage) => {
      stage.groups.forEach((group) => {
        [group.player1, group.player2].forEach((player) => {
          if (!player.documentId || !player.name) return;
          byId.set(player.documentId, {
            name: player.name,
            country: player.country,
          });
        });
      });
    });
    const players = [...byId.values()];
    return {
      list: players,
      resolve(label: string | null) {
        const query = normalizeLookupText(label);
        if (!query) return null;
        return (
          players.find((player) => {
            const full = normalizeLookupText(player.name);
            return (
              full === query ||
              full.includes(query) ||
              query.includes(full) ||
              full.split(" ").some((part) => part === query)
            );
          }) ?? null
        );
      },
    };
  }, [eventStages]);

  const timetableSlots = useMemo<NormalizedTimetableSlot[]>(() => {
    if (!eventData?.data?.timetable_slots) return [];

    const visibleSlots = toRelationArray(eventData.data.timetable_slots)
      .map((slot, index) => {
        const normalized = normalizeEntity<any>(slot, `slot-${index}`);
        const stage = normalized.stage
          ? normalizeEntity<{ title?: unknown }>(
              normalized.stage,
              `${normalized.id}-stage`,
            )
          : null;
        const match = normalized.match
          ? normalizeEntity<{
              number?: unknown;
              group_label?: unknown;
              round?: unknown;
              player1?: unknown;
              player2?: unknown;
            }>(normalized.match, `${normalized.id}-match`)
          : null;
        const player1 = match
          ? normalizeEntity<{ full_name?: unknown; full_name_en?: unknown }>(
              match.player1,
              `${match.id}-p1`,
            )
          : null;
        const player2 = match
          ? normalizeEntity<{ full_name?: unknown; full_name_en?: unknown }>(
              match.player2,
              `${match.id}-p2`,
            )
          : null;
        const player1Name =
          typeof player1?.full_name_en === "string" && player1.full_name_en.trim()
            ? player1.full_name_en
            : typeof player1?.full_name === "string"
              ? player1.full_name
              : normalized.metadata &&
                  typeof normalized.metadata === "object" &&
                  typeof (normalized.metadata as Record<string, unknown>).resolvedPlayer1Name === "string"
                ? ((normalized.metadata as Record<string, unknown>).resolvedPlayer1Name as string)
                : "";
        const player2Name =
          typeof player2?.full_name_en === "string" && player2.full_name_en.trim()
            ? player2.full_name_en
            : typeof player2?.full_name === "string"
              ? player2.full_name
              : normalized.metadata &&
                  typeof normalized.metadata === "object" &&
                  typeof (normalized.metadata as Record<string, unknown>).resolvedPlayer2Name === "string"
                ? ((normalized.metadata as Record<string, unknown>).resolvedPlayer2Name as string)
                : "";
        const player1Country =
          player1 &&
          typeof (player1 as Record<string, unknown>).country === "string"
            ? ((player1 as Record<string, unknown>).country as string)
            : normalized.metadata &&
                typeof normalized.metadata === "object" &&
                typeof (normalized.metadata as Record<string, unknown>).resolvedPlayer1Country === "string"
              ? ((normalized.metadata as Record<string, unknown>).resolvedPlayer1Country as string)
            : null;
        const player2Country =
          player2 &&
          typeof (player2 as Record<string, unknown>).country === "string"
            ? ((player2 as Record<string, unknown>).country as string)
            : normalized.metadata &&
                typeof normalized.metadata === "object" &&
                typeof (normalized.metadata as Record<string, unknown>).resolvedPlayer2Country === "string"
              ? ((normalized.metadata as Record<string, unknown>).resolvedPlayer2Country as string)
            : null;
        const groupNumber = toNumber(match?.number) ?? toNumber(
          normalized.metadata &&
            typeof normalized.metadata === "object" &&
            "groupNumber" in normalized.metadata
            ? (normalized.metadata as Record<string, unknown>).groupNumber
            : null,
        );
        const matchNumber = toNumber(
          normalized.metadata &&
            typeof normalized.metadata === "object" &&
            "matchNumber" in normalized.metadata
            ? (normalized.metadata as Record<string, unknown>).matchNumber
            : null,
        );
        const trainingPlayerName =
          normalized.metadata &&
          typeof normalized.metadata === "object" &&
          typeof (normalized.metadata as Record<string, unknown>).trainingPlayerName === "string"
            ? ((normalized.metadata as Record<string, unknown>).trainingPlayerName as string)
            : "";
        const trainingPlayerCountry =
          normalized.metadata &&
          typeof normalized.metadata === "object" &&
          typeof (normalized.metadata as Record<string, unknown>).trainingPlayerCountry === "string"
            ? ((normalized.metadata as Record<string, unknown>).trainingPlayerCountry as string)
            : null;
        const linkedMatchDocumentId =
          normalized.metadata &&
          typeof normalized.metadata === "object" &&
          typeof (normalized.metadata as Record<string, unknown>).linkedMatchDocumentId === "string"
            ? ((normalized.metadata as Record<string, unknown>).linkedMatchDocumentId as string)
            : null;
        // Placement stages ("Ranking 9-22") store their pair label (9-10, 11-12…)
        // in group_label, not in `number`: the Group column must show that label
        // instead of turning the match index into a group letter.
        const matchGroupLabel =
          typeof match?.group_label === "string" && match.group_label.trim()
            ? match.group_label.trim()
            : null;
        const matchRound =
          typeof match?.round === "string" && match.round.trim()
            ? match.round.trim().toLowerCase()
            : null;
        const resolvedTrainingPlayer =
          normalized.slot_type === "training"
            ? timetableTrainingPlayers.resolve(
                trainingPlayerName ||
                  (typeof normalized.subtitle === "string" ? normalized.subtitle : "") ||
                  (typeof normalized.title === "string" ? normalized.title : ""),
              )
            : null;

        return {
          id: normalized.id,
          documentId: normalized.documentId,
          slotType:
            typeof normalized.slot_type === "string" && normalized.slot_type.trim()
              ? normalized.slot_type
              : "match",
          title: typeof normalized.title === "string" ? normalized.title : "",
          subtitle:
            typeof normalized.subtitle === "string" ? normalized.subtitle : "",
          description:
            typeof normalized.description === "string"
              ? normalized.description
              : "",
          date: typeof normalized.date === "string" ? normalized.date : "",
          time: typeof normalized.time === "string" ? normalized.time : "",
          dateTime:
            typeof normalized.date_time === "string"
              ? normalized.date_time
              : null,
          tableLabel:
            typeof normalized.table_label === "string"
              ? normalized.table_label
              : "",
          tableOrder: toNumber(normalized.table_order),
          slotOrder: toNumber(normalized.slot_order),
          slotStatus:
            typeof normalized.slot_status === "string" && normalized.slot_status.trim()
              ? normalized.slot_status
              : "scheduled",
          isVisible: normalized.is_visible !== false,
          isPublished: normalized.is_published === true,
          source:
            typeof normalized.source === "string" ? normalized.source : "",
          metadata:
            normalized.metadata && typeof normalized.metadata === "object"
              ? (normalized.metadata as Record<string, unknown>)
              : null,
          customStageLabel:
            normalized.metadata &&
            typeof normalized.metadata === "object" &&
            typeof (normalized.metadata as Record<string, unknown>).customStageLabel === "string"
              ? ((normalized.metadata as Record<string, unknown>).customStageLabel as string).trim() || null
              : null,
          stageTitle:
            typeof stage?.title === "string" && stage.title.trim()
              ? stage.title
              : null,
          stageDocumentId: stage?.documentId ?? null,
          groupNumber,
          matchNumber,
          matchLabel:
            player1Name || player2Name
              ? [player1Name, player2Name].filter(Boolean).join(" vs ")
              : matchNumber !== null
                ? `Match ${matchNumber}`
                : null,
          trainingPlayerName:
            trainingPlayerName || resolvedTrainingPlayer?.name || null,
          trainingPlayerCountry:
            trainingPlayerCountry || resolvedTrainingPlayer?.country || null,
          matchPlayer1Name: player1Name || null,
          matchPlayer2Name: player2Name || null,
          matchPlayer1Country:
            player1Country,
          matchPlayer2Country:
            player2Country,
          matchDocumentId: match?.documentId ?? linkedMatchDocumentId,
          matchGroupLabel,
          matchRound,
        } satisfies NormalizedTimetableSlot;
      })
      .filter((slot) => slot.isVisible);

    const publicSlots = visibleSlots.some((slot) => slot.isPublished)
      ? visibleSlots.filter((slot) => slot.isPublished)
      : visibleSlots;

    return publicSlots
      .sort((a, b) => {
        if (
          a.slotOrder !== null &&
          b.slotOrder !== null &&
          a.slotOrder !== b.slotOrder
        ) {
          return a.slotOrder - b.slotOrder;
        }
        if (a.slotOrder !== null) return -1;
        if (b.slotOrder !== null) return 1;

        const aHasCalendarInfo = Boolean(a.dateTime || a.date || a.time);
        const bHasCalendarInfo = Boolean(b.dateTime || b.date || b.time);
        if (aHasCalendarInfo !== bHasCalendarInfo) {
          return aHasCalendarInfo ? -1 : 1;
        }
        const aDateTime = a.dateTime ? Date.parse(a.dateTime) : Number.NaN;
        const bDateTime = b.dateTime ? Date.parse(b.dateTime) : Number.NaN;
        if (
          !Number.isNaN(aDateTime) &&
          !Number.isNaN(bDateTime) &&
          aDateTime !== bDateTime
        ) {
          return aDateTime - bDateTime;
        }
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        if (a.time !== b.time) return a.time.localeCompare(b.time);
        if (
          a.tableOrder !== null &&
          b.tableOrder !== null &&
          a.tableOrder !== b.tableOrder
        ) {
          return a.tableOrder - b.tableOrder;
        }
        if (a.tableOrder !== null) return -1;
        if (b.tableOrder !== null) return 1;
        if (sortTableLabel(a.tableLabel) !== sortTableLabel(b.tableLabel)) {
          return sortTableLabel(a.tableLabel).localeCompare(
            sortTableLabel(b.tableLabel),
          );
        }
        if (a.matchNumber !== null && b.matchNumber !== null && a.matchNumber !== b.matchNumber) {
          return a.matchNumber - b.matchNumber;
        }
        if (a.matchNumber !== null) return -1;
        if (b.matchNumber !== null) return 1;
        return a.id.localeCompare(b.id);
      });
  }, [eventData, timetableTrainingPlayers]);

  const galleryImages = useMemo<TournamentGalleryImage[]>(() => {
    if (!eventData?.data?.gallery_images) return [];

    return toRelationArray(eventData.data.gallery_images)
      .map((image, index) => {
        const normalized = normalizeEntity<any>(image, `gallery-image-${index}`);
        const formats =
          normalized.formats && typeof normalized.formats === "object"
            ? (normalized.formats as Record<string, unknown>)
            : null;
        const previewUrl =
          normalizeMediaUrl(formats?.large) ||
          normalizeMediaUrl(formats?.medium) ||
          normalizeMediaUrl(formats?.small) ||
          normalizeMediaUrl(normalized) ||
          normalizeMediaUrl(formats?.thumbnail) ||
          normalizeMediaUrl(normalized);
        const originalUrl = normalizeMediaUrl(normalized);
        const mediaId = toNumber(
          (image as { id?: unknown } | null)?.id ?? normalized.id,
        );

        return {
          id: normalized.id,
          mediaId,
          name:
            typeof normalized.name === "string" && normalized.name.trim()
              ? normalized.name.trim()
              : `Photo ${index + 1}`,
          alt:
            typeof normalized.alternativeText === "string" &&
            normalized.alternativeText.trim()
              ? normalized.alternativeText.trim()
              : null,
          caption:
            typeof normalized.caption === "string" && normalized.caption.trim()
              ? normalized.caption.trim()
              : null,
          capturedAt: null,
          previewUrl: previewUrl ?? originalUrl,
          originalUrl,
        } satisfies TournamentGalleryImage;
      })
      .filter((image) => Boolean(image.originalUrl));
  }, [eventData]);

  const galleryVideoFiles = useMemo<TournamentGalleryVideoFile[]>(() => {
    if (!eventData?.data?.gallery_video_files) return [];

    return toRelationArray(eventData.data.gallery_video_files)
      .map((video, index) => {
        const normalized = normalizeEntity<any>(video, `gallery-video-${index}`);
        const mediaId = toNumber(
          (video as { id?: unknown } | null)?.id ?? normalized.id,
        );
        const fileUrl = normalizeMediaUrl(normalized);

        return {
          id: normalized.id,
          mediaId,
          name:
            typeof normalized.name === "string" && normalized.name.trim()
              ? normalized.name.trim()
              : `Video ${index + 1}`,
          createdAt:
            typeof normalized.createdAt === "string" && normalized.createdAt.trim()
              ? normalized.createdAt.trim()
              : null,
          fileUrl,
          mime:
            typeof normalized.mime === "string" && normalized.mime.trim()
              ? normalized.mime.trim()
              : null,
        } satisfies TournamentGalleryVideoFile;
      })
      .filter((video) => Boolean(video.fileUrl));
  }, [eventData]);
  const galleryVideos = useMemo(
    () => normalizeGalleryVideoEntries(eventData?.data?.gallery_videos ?? []),
    [eventData],
  );
  const gallerySections = useMemo<TournamentGallerySection[]>(() => {
    const imageByMediaId = new Map<number, TournamentGalleryImage>();
    galleryImages.forEach((image) => {
      if (typeof image.mediaId === "number" && Number.isFinite(image.mediaId)) {
        imageByMediaId.set(image.mediaId, image);
      }
    });
    const videoByMediaId = new Map<number, TournamentGalleryVideoFile>();
    galleryVideoFiles.forEach((video) => {
      if (typeof video.mediaId === "number" && Number.isFinite(video.mediaId)) {
        videoByMediaId.set(video.mediaId, video);
      }
    });

    const rawSections = Array.isArray(eventData?.data?.gallery_sections)
      ? (eventData?.data?.gallery_sections as Array<Record<string, unknown>>)
      : [];

    const normalizedSections = rawSections
      .map((section, index) => {
        const title =
          typeof section.title === "string" && section.title.trim()
            ? section.title.trim()
            : `Folder ${index + 1}`;
        const stageDocumentId =
          typeof section.stageDocumentId === "string" &&
          section.stageDocumentId.trim()
            ? section.stageDocumentId.trim()
            : null;
        const imageEntries = Array.isArray(section.images)
          ? section.images
          : [];
        const images =
          imageEntries.length > 0
            ? imageEntries
                .map((entry, imageIndex) => {
                  if (!entry || typeof entry !== "object") return null;
                  const record = entry as Record<string, unknown>;
                  const mediaId = toNumber(record.mediaId);
                  if (mediaId === null) return null;
                  const baseImage = imageByMediaId.get(mediaId) ?? null;
                  if (!baseImage) return null;
                  const title =
                    typeof record.title === "string" && record.title.trim()
                      ? record.title.trim()
                      : baseImage.name;
                  const altText =
                    typeof record.altText === "string" && record.altText.trim()
                      ? record.altText.trim()
                      : typeof record.alternativeText === "string" &&
                          record.alternativeText.trim()
                        ? record.alternativeText.trim()
                        : baseImage.alt;
                  const caption =
                    typeof record.caption === "string" && record.caption.trim()
                      ? record.caption.trim()
                      : baseImage.caption;
                  const capturedAt =
                    typeof record.capturedAt === "string" && record.capturedAt.trim()
                      ? record.capturedAt.trim()
                      : typeof record.dateTaken === "string" &&
                          record.dateTaken.trim()
                        ? record.dateTaken.trim()
                        : null;

                  return {
                    ...baseImage,
                    id:
                      typeof record.id === "string" && record.id.trim()
                        ? record.id.trim()
                        : `${baseImage.id}-${imageIndex + 1}`,
                    name: title,
                    alt: altText,
                    caption,
                    capturedAt,
                  } satisfies TournamentGalleryImage;
                })
                .filter((image): image is TournamentGalleryImage => Boolean(image))
            : (Array.isArray(section.imageIds)
                ? section.imageIds
                    .map((value) => toNumber(value))
                    .filter((value): value is number => value !== null)
                    .map((imageId) => imageByMediaId.get(imageId) ?? null)
                    .filter((image): image is TournamentGalleryImage => Boolean(image))
                : []);
        const videos = normalizeGalleryVideoEntries(section.videos ?? []).reduce<
          TournamentGallerySectionVideo[]
        >((accumulator, video) => {
          if (video.kind === "upload" && video.mediaId !== null) {
            const uploadedVideo = videoByMediaId.get(video.mediaId) ?? null;
            if (!uploadedVideo?.fileUrl) return accumulator;
            accumulator.push({
              id: video.id,
              title: video.title || uploadedVideo.name || "Tournament video",
              kind: "upload",
              createdAt: uploadedVideo.createdAt,
              youtubeUrl: null,
              soopUrl: null,
              videoId: null,
              mediaId: video.mediaId,
              fileUrl: uploadedVideo.fileUrl,
              fileName: uploadedVideo.name,
            });
            return accumulator;
          }

          if (video.kind === "soop" && video.soopUrl) {
            accumulator.push({
              id: video.id,
              title: video.title || "SOOP video",
              kind: "soop",
              createdAt: null,
              youtubeUrl: null,
              soopUrl: video.soopUrl,
              videoId: null,
              mediaId: null,
              fileUrl: null,
              fileName: null,
            });
            return accumulator;
          }

          if (video.kind === "youtube" && video.videoId) {
            accumulator.push({
              id: video.id,
              title: video.title || "Tournament video",
              kind: "youtube",
              createdAt: null,
              youtubeUrl: video.youtubeUrl,
              soopUrl: null,
              videoId: video.videoId,
              mediaId: null,
              fileUrl: null,
              fileName: null,
            });
          }

          return accumulator;
        }, []);
        return {
          key:
            typeof section.key === "string" && section.key.trim()
              ? section.key.trim()
              : stageDocumentId || `section-${index + 1}`,
          title,
          stageDocumentId,
          images,
          videos,
        } satisfies TournamentGallerySection;
      })
      .filter((section) => section.images.length > 0 || section.videos.length > 0);

    if (normalizedSections.length > 0) return normalizedSections;

    return [
      {
        key: GENERAL_SECTION_KEY,
        title: "General",
        stageDocumentId: null,
        images: galleryImages.slice().reverse(),
        videos: [
          ...galleryVideoFiles.map((video) => ({
            id: `upload-${video.id}`,
            title: video.name || "Tournament video",
            kind: "upload" as const,
            createdAt: video.createdAt,
            youtubeUrl: null,
            soopUrl: null,
            videoId: null,
            mediaId: video.mediaId,
            fileUrl: video.fileUrl,
            fileName: video.name,
          })),
          ...galleryVideos
            .filter((video) => video.kind === "youtube" && video.videoId)
            .map((video) => ({
              id: video.id,
              title: video.title || "Tournament video",
              kind: "youtube" as const,
              createdAt: null,
              youtubeUrl: video.youtubeUrl,
              soopUrl: null,
              videoId: video.videoId ?? null,
              mediaId: null,
              fileUrl: null,
              fileName: null,
            })),
        ],
      },
    ].filter((section) => section.images.length > 0 || section.videos.length > 0);
  }, [eventData, galleryImages, galleryVideoFiles, galleryVideos]);
  const flatGalleryImages = useMemo(
    () =>
      gallerySections.flatMap((section) =>
        section.images.map((image) => ({
          ...image,
          sectionTitle: section.title,
        })),
      ),
    [gallerySections],
  );
  const hasGalleryContent = gallerySections.length > 0;
  const activeGallerySection = useMemo(() => {
    if (gallerySections.length === 0) return null;
    if (!activeGallerySectionKey) return null;
    return gallerySections.find((section) => section.key === activeGallerySectionKey) ?? null;
  }, [activeGallerySectionKey, gallerySections]);
  const visibleActiveGalleryImages = useMemo(
    () => activeGallerySection?.images.slice(0, visibleGalleryImageCount) ?? [],
    [activeGallerySection, visibleGalleryImageCount],
  );
  const hasMoreActiveGalleryImages =
    Boolean(activeGallerySection) &&
    visibleGalleryImageCount < (activeGallerySection?.images.length ?? 0);
  const selectedGalleryImage =
    selectedGalleryImageIndex !== null &&
    selectedGalleryImageIndex >= 0 &&
    selectedGalleryImageIndex < flatGalleryImages.length
      ? flatGalleryImages[selectedGalleryImageIndex]
      : null;

  /* Κατέβασμα εικόνας: τα media είναι σε άλλο origin, άρα το `download` του <a>
     δεν δουλεύει — περνάμε από το /api/download που το σερβίρει ως attachment. */
  const buildGalleryDownloadHref = (
    url: string | null | undefined,
    name?: string | null,
  ): string | null => {
    if (!url) return null;
    const params = new URLSearchParams({ url });
    if (name && name.trim()) params.set("name", name.trim());
    return `/api/download?${params.toString()}`;
  };
  const isPosterGallerySection =
    Boolean(activeGallerySection) &&
    (activeGallerySection?.key === "poster" ||
      (activeGallerySection?.title ?? "").trim().toUpperCase() === "POSTER");
  const posterDownloadHref = isPosterGallerySection
    ? buildGalleryDownloadHref(
        activeGallerySection?.images[0]?.originalUrl,
        activeGallerySection?.images[0]?.name,
      )
    : null;

  useEffect(() => {
    if (gallerySections.length === 0) {
      setActiveGallerySectionKey(null);
      return;
    }

    setActiveGallerySectionKey((current) => {
      if (current && gallerySections.some((section) => section.key === current)) {
        return current;
      }
      return null;
    });
  }, [gallerySections]);

  useEffect(() => {
    if (selectedGalleryImageIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedGalleryImageIndex(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedGalleryImageIndex]);

  useEffect(() => {
    setVisibleGalleryImageCount(GALLERY_IMAGE_BATCH_SIZE);
  }, [activeGallerySectionKey]);

  useEffect(() => {
    if (!hasMoreActiveGalleryImages) return;
    const target = galleryLoadMoreRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setVisibleGalleryImageCount((current) =>
          Math.min(
            current + GALLERY_IMAGE_BATCH_SIZE,
            activeGallerySection?.images.length ?? current,
          ),
        );
      },
      { rootMargin: "600px 0px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [activeGallerySection, hasMoreActiveGalleryImages]);

  const isYouthTournament = useMemo(() => {
    const normalizedCategory = String(summary.category || "").trim().toLowerCase();
    return normalizedCategory === "youth" || normalizedCategory.includes("youth");
  }, [summary.category]);

  const seriesLeaderboardByPlayerId = useMemo(() => {
    const next = new Map<
      string,
      {
        rank: number | null;
        totalPoints: number;
      }
    >();

    (initialSeriesData?.leaderboard ?? []).forEach((row) => {
      const playerDocumentId = String(row.playerDocumentId || "").trim();
      if (!playerDocumentId) return;
      next.set(playerDocumentId, {
        rank: typeof row.rank === "number" && Number.isFinite(row.rank) ? row.rank : null,
        totalPoints:
          typeof row.totalPoints === "number" && Number.isFinite(row.totalPoints)
            ? row.totalPoints
            : 0,
      });
    });

    return next;
  }, [initialSeriesData]);

  const isSeriesTournament = Boolean(summary.rankingSeriesSlug);

  useEffect(() => {
    if (!isYouthTournament && participantSortMode === "age") {
      setParticipantSortMode("registration");
    }
    if (!isSeriesTournament && participantSortMode === "ranking") {
      setParticipantSortMode("registration");
    }
  }, [isSeriesTournament, isYouthTournament, participantSortMode]);

  const tournamentParticipants = useMemo<TournamentParticipantRow[]>(() => {
    const photoFallbackByPlayerKey = new Map<string, string>();
    const rememberPlayerPhoto = (player: unknown, fallbackId: string) => {
      const normalizedPlayer = normalizeEntity<{ photo_main?: unknown }>(player, fallbackId);
      const photoUrl = normalizeMediaUrl(
        (normalizedPlayer as { photo_main?: { url?: unknown } | unknown }).photo_main,
      );
      if (!photoUrl) return;
      [normalizedPlayer.id, normalizedPlayer.documentId]
        .filter((key): key is string => typeof key === "string" && key.trim().length > 0)
        .forEach((key) => photoFallbackByPlayerKey.set(key, photoUrl));
    };

    toRelationArray(eventData?.data?.results_final).forEach((result, index) => {
      const normalizedResult = normalizeEntity<{ player?: unknown }>(
        result,
        `participant-final-result-${index + 1}`,
      );
      if (normalizedResult.player) {
        rememberPlayerPhoto(normalizedResult.player, `participant-final-player-${index + 1}`);
      }
    });

    toRelationArray(eventData?.data?.event_stages).forEach((stage, stageIndex) => {
      const normalizedStage = normalizeEntity<{ groups?: unknown; results?: unknown }>(
        stage,
        `participant-photo-stage-${stageIndex + 1}`,
      );
      toRelationArray(normalizedStage.results).forEach((result, resultIndex) => {
        const normalizedResult = normalizeEntity<{ player?: unknown }>(
          result,
          `participant-stage-result-${stageIndex + 1}-${resultIndex + 1}`,
        );
        if (normalizedResult.player) {
          rememberPlayerPhoto(
            normalizedResult.player,
            `participant-stage-result-player-${stageIndex + 1}-${resultIndex + 1}`,
          );
        }
      });

      toRelationArray(normalizedStage.groups).forEach((group, groupIndex) => {
        const normalizedGroup = normalizeEntity<{ player1?: unknown; player2?: unknown }>(
          group,
          `participant-photo-group-${stageIndex + 1}-${groupIndex + 1}`,
        );
        [normalizedGroup.player1, normalizedGroup.player2].forEach((player, playerIndex) => {
          if (player) {
            rememberPlayerPhoto(
              player,
              `participant-group-player-${stageIndex + 1}-${groupIndex + 1}-${playerIndex + 1}`,
            );
          }
        });
      });
    });

    if (eventData?.data?.players) {
      return toRelationArray(eventData.data.players).map((player, index) => {
        const normalized = normalizeEntity<{
          full_name?: unknown;
          full_name_en?: unknown;
          country?: unknown;
          status?: unknown;
          birth_date?: unknown;
        }>(player, `participant-${index + 1}`);

        const nativeName =
          typeof normalized.full_name === "string" && normalized.full_name.trim()
            ? normalized.full_name.trim()
            : null;

        const name =
          typeof normalized.full_name_en === "string" && normalized.full_name_en.trim()
            ? normalized.full_name_en.trim()
            : nativeName ?? `Player ${index + 1}`;

        const country =
          typeof normalized.country === "string" && normalized.country.trim()
            ? normalized.country.trim()
            : null;
        const photoUrl = normalizeMediaUrl(
          (normalized as { photo_main?: { url?: unknown } | unknown }).photo_main,
        ) ?? photoFallbackByPlayerKey.get(normalized.documentId ?? "") ?? photoFallbackByPlayerKey.get(normalized.id) ?? null;

        return {
          id: normalized.id,
          documentId: normalized.documentId ?? null,
          name,
          nameNative: nativeName,
          country,
          photoUrl,
          birthDate: normalizeDateOnly(normalized.birth_date),
          registrationOrder: index,
          stableDisplayNumber: index + 1,
          seriesRank: null,
          seriesTotalPoints: 0,
        };
      });
    }

    const uniquePlayers = new Map<string, TournamentParticipantRow>();
    const stages = toRelationArray(eventData?.data?.event_stages);

    stages.forEach((stage, stageIndex) => {
      const normalizedStage = normalizeEntity<{ groups?: unknown; results?: unknown }>(
        stage,
        `participant-stage-${stageIndex + 1}`,
      );
      const groups = toRelationArray(normalizedStage.groups);
      groups.forEach((group, groupIndex) => {
        const normalizedGroup = normalizeEntity<{
          player1?: unknown;
          player2?: unknown;
          player1_local_key?: unknown;
          player2_local_key?: unknown;
        }>(
          group,
          `participant-group-${groupIndex + 1}`,
        );
        const sideLocalKeys = [
          normalizedGroup.player1_local_key,
          normalizedGroup.player2_local_key,
        ];
        [normalizedGroup.player1, normalizedGroup.player2].forEach((player, playerIndex) => {
          // Θέση αναμονής για πρόκριση (`eoaa-slot:…`) δεν είναι αθλητής.
          if (isPlaceholderLocalKey(sideLocalKeys[playerIndex])) return;
          if (!player) return;
          const normalizedPlayer = normalizeEntity<{
            full_name?: unknown;
            full_name_en?: unknown;
            country?: unknown;
            birth_date?: unknown;
          }>(player, `derived-participant-${groupIndex + 1}-${playerIndex + 1}`);
          if (uniquePlayers.has(normalizedPlayer.id)) return;
          const nativeName =
            typeof normalizedPlayer.full_name === "string" && normalizedPlayer.full_name.trim()
              ? normalizedPlayer.full_name.trim()
              : null;
          const name =
            typeof normalizedPlayer.full_name_en === "string" && normalizedPlayer.full_name_en.trim()
              ? normalizedPlayer.full_name_en.trim()
              : nativeName ?? `Player ${uniquePlayers.size + 1}`;
          const country =
            typeof normalizedPlayer.country === "string" && normalizedPlayer.country.trim()
              ? normalizedPlayer.country.trim()
              : null;
          const photoUrl = normalizeMediaUrl(
            (normalizedPlayer as { photo_main?: { url?: unknown } | unknown }).photo_main,
          ) ??
            photoFallbackByPlayerKey.get(normalizedPlayer.documentId ?? "") ??
            photoFallbackByPlayerKey.get(normalizedPlayer.id) ??
            null;
          uniquePlayers.set(normalizedPlayer.id, {
            id: normalizedPlayer.id,
            documentId: normalizedPlayer.documentId ?? null,
            name,
            nameNative: nativeName,
            country,
            photoUrl,
            birthDate: normalizeDateOnly(normalizedPlayer.birth_date),
            registrationOrder: uniquePlayers.size,
            stableDisplayNumber: uniquePlayers.size + 1,
            seriesRank: null,
            seriesTotalPoints: 0,
          });
        });
      });

      // Φάσεις ΧΩΡΙΣ ζευγάρια αγώνων (π.χ. φάση με θέσεις/placeholders πρόκρισης):
      // οι συμμετέχοντες υπάρχουν ως αποτελέσματα φάσης. Χωρίς αυτό, η σελίδα έδειχνε
      // μόνο όσους είχαν ήδη αγώνα (η πρώτη φάση) και όχι όλους όσους θα παίξουν.
      const stageResults = toRelationArray(
        (normalizedStage as { results?: unknown }).results,
      );
      stageResults.forEach((result, resultIndex) => {
        const normalizedResult = normalizeEntity<{ player?: unknown }>(
          result,
          `derived-result-${resultIndex + 1}`,
        );
        if (!normalizedResult.player) return;
        const normalizedPlayer = normalizeEntity<{
          full_name?: unknown;
          full_name_en?: unknown;
          country?: unknown;
          birth_date?: unknown;
        }>(normalizedResult.player, `derived-result-player-${resultIndex + 1}`);
        if (uniquePlayers.has(normalizedPlayer.id)) return;
        const nativeName =
          typeof normalizedPlayer.full_name === "string" && normalizedPlayer.full_name.trim()
            ? normalizedPlayer.full_name.trim()
            : null;
        const name =
          typeof normalizedPlayer.full_name_en === "string" && normalizedPlayer.full_name_en.trim()
            ? normalizedPlayer.full_name_en.trim()
            : nativeName ?? `Player ${uniquePlayers.size + 1}`;
        const country =
          typeof normalizedPlayer.country === "string" && normalizedPlayer.country.trim()
            ? normalizedPlayer.country.trim()
            : null;
        const photoUrl =
          normalizeMediaUrl(
            (normalizedPlayer as { photo_main?: { url?: unknown } | unknown }).photo_main,
          ) ??
          photoFallbackByPlayerKey.get(normalizedPlayer.documentId ?? "") ??
          photoFallbackByPlayerKey.get(normalizedPlayer.id) ??
          null;
        uniquePlayers.set(normalizedPlayer.id, {
          id: normalizedPlayer.id,
          documentId: normalizedPlayer.documentId ?? null,
          name,
          nameNative: nativeName,
          country,
          photoUrl,
          birthDate: normalizeDateOnly(normalizedPlayer.birth_date),
          registrationOrder: uniquePlayers.size,
          stableDisplayNumber: uniquePlayers.size + 1,
          seriesRank: null,
          seriesTotalPoints: 0,
        });
      });
    });

    return Array.from(uniquePlayers.values());
  }, [eventData]);

  const participantsWithSeriesData = useMemo<TournamentParticipantRow[]>(() => {
    return tournamentParticipants.map((player) => {
      const ranking = player.documentId ? seriesLeaderboardByPlayerId.get(player.documentId) : null;
      return {
        ...player,
        seriesRank: ranking?.rank ?? null,
        seriesTotalPoints: ranking?.totalPoints ?? 0,
      };
    });
  }, [seriesLeaderboardByPlayerId, tournamentParticipants]);

  const participantSearchTokens = useMemo(
    () => foldSearchText(participantSearchQuery).split(/\s+/).filter(Boolean),
    [participantSearchQuery],
  );

  const searchedTournamentParticipants = useMemo<TournamentParticipantRow[]>(() => {
    if (participantSearchTokens.length === 0) return participantsWithSeriesData;
    return participantsWithSeriesData.filter((row) => {
      const haystack = buildParticipantSearchHaystack(row);
      return participantSearchTokens.every(
        (token) =>
          haystack.includes(token) || haystack.includes(transliterateSearchText(token)),
      );
    });
  }, [participantSearchTokens, participantsWithSeriesData]);

  const visibleTournamentParticipants = useMemo<TournamentParticipantRow[]>(() => {
    const rows = [...searchedTournamentParticipants];

    if (participantSortMode === "age") {
      rows.sort((left, right) => {
        const leftBirthDate = left.birthDate;
        const rightBirthDate = right.birthDate;

        if (leftBirthDate && rightBirthDate && leftBirthDate !== rightBirthDate) {
          return participantAgeDirection === "asc"
            ? leftBirthDate.localeCompare(rightBirthDate)
            : rightBirthDate.localeCompare(leftBirthDate);
        }
        if (leftBirthDate && !rightBirthDate) return -1;
        if (!leftBirthDate && rightBirthDate) return 1;
        return left.registrationOrder - right.registrationOrder;
      });
      return rows;
    }

    if (participantSortMode === "ranking") {
      rows.sort((left, right) => {
        if (left.seriesRank !== null && right.seriesRank !== null && left.seriesRank !== right.seriesRank) {
          return participantRankingDirection === "asc"
            ? left.seriesRank - right.seriesRank
            : right.seriesRank - left.seriesRank;
        }
        if (left.seriesRank !== null && right.seriesRank === null) {
          return participantRankingDirection === "asc" ? -1 : 1;
        }
        if (left.seriesRank === null && right.seriesRank !== null) {
          return participantRankingDirection === "asc" ? 1 : -1;
        }
        if (left.seriesTotalPoints !== right.seriesTotalPoints) {
          return participantRankingDirection === "asc"
            ? right.seriesTotalPoints - left.seriesTotalPoints
            : left.seriesTotalPoints - right.seriesTotalPoints;
        }
        return left.registrationOrder - right.registrationOrder;
      });
      return rows;
    }

    rows.sort((left, right) => left.registrationOrder - right.registrationOrder);
    return rows;
  }, [
    participantAgeDirection,
    participantRankingDirection,
    participantSortMode,
    searchedTournamentParticipants,
  ]);

  const eventTimezoneName = useMemo(() => {
    const raw =
      eventData?.data?.timetable_config &&
      typeof eventData.data.timetable_config === "object"
        ? (eventData.data.timetable_config as { timezoneName?: unknown })
            .timezoneName
        : null;
    return typeof raw === "string" && raw.trim() ? raw.trim() : null;
  }, [eventData]);

  const eventTimezoneOffsetMinutes = useMemo(() => {
    const raw =
      eventData?.data?.timetable_config &&
      typeof eventData.data.timetable_config === "object"
        ? (eventData.data.timetable_config as { timezoneOffsetMinutes?: unknown })
            .timezoneOffsetMinutes
        : null;
    // null while event data has not loaded yet (or no timezone configured). The
    // display fallback (180) must NEVER be treated as the event timezone: it used
    // to get persisted to localStorage before the real value arrived, so every
    // later visit showed Greece time for events in other zones.
    return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
  }, [eventData]);

  /**
   * Ζώνη ώρας της χώρας διεξαγωγής. Το time table ξεκινά ΠΑΝΤΑ από την ώρα του
   * τόπου που γίνεται το τουρνουά (π.χ. Βέλγιο → Europe/Brussels) και όχι από
   * αποθηκευμένο/λάθος GMT του event· ο χρήστης μπορεί μετά να διαλέξει τη δική του.
   */
  const venueTimezoneName = useMemo(() => {
    const country = summary.venueCountry ?? summary.clubCountry ?? null;
    return getCountryTimezone(country);
  }, [summary.venueCountry, summary.clubCountry]);

  const timetableMatchNodeLabelByNumber = useMemo(() => {
    const next = new Map<number, string>();
    timetableSlots.forEach((slot) => {
      if (slot.matchNumber === null) return;
      const label = buildOwnMatchNodeLabel(slot.matchNumber, slot.metadata);
      if (label) next.set(slot.matchNumber, label);
    });
    return next;
  }, [timetableSlots]);

  useEffect(() => {
    const storageKey = publicTimezoneStorageKey(summary.documentId);
    if (typeof window === "undefined") {
      return;
    }
    const stored = window.localStorage.getItem(storageKey);
    if (stored !== null) {
      if (stored.startsWith("zone:")) {
        const zoneName = stored.slice(5);
        if (zoneName) {
          setSelectedTimezone({ kind: "zone", zoneName });
          return;
        }
      } else {
        const parsed = Number(stored);
        if (Number.isFinite(parsed)) {
          // A stored GMT+03 that contradicts the event's real timezone is a stale
          // entry written by the old pre-load fallback bug — drop it and re-derive
          // from the event timezone. Other explicit user choices are respected.
          if (
            parsed === 180 &&
            eventTimezoneOffsetMinutes !== null &&
            eventTimezoneOffsetMinutes !== 180
          ) {
            window.localStorage.removeItem(storageKey);
          } else {
            setSelectedTimezone({ kind: "offset", offsetMinutes: parsed });
            return;
          }
        }
      }
    }
    // Καμία αποθηκευμένη επιλογή: ξεκινάμε από τη ζώνη της χώρας διεξαγωγής
    // (DST-aware), μετά από τη ζώνη του event, και τελευταία από το fixed offset.
    if (venueTimezoneName) {
      setSelectedTimezone({ kind: "zone", zoneName: venueTimezoneName });
    } else if (eventTimezoneName) {
      setSelectedTimezone({ kind: "zone", zoneName: eventTimezoneName });
    } else if (eventTimezoneOffsetMinutes !== null) {
      setSelectedTimezone({
        kind: "offset",
        offsetMinutes: eventTimezoneOffsetMinutes,
      });
    }
  }, [
    eventTimezoneName,
    eventTimezoneOffsetMinutes,
    venueTimezoneName,
    summary.documentId,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (selectedTimezone === null) return;
    const storageKey = publicTimezoneStorageKey(summary.documentId);
    const raw =
      selectedTimezone.kind === "zone"
        ? `zone:${selectedTimezone.zoneName}`
        : String(selectedTimezone.offsetMinutes);
    window.localStorage.setItem(storageKey, raw);
  }, [selectedTimezone, summary.documentId]);

  const timezoneOptions = useMemo(
    () => [
      // Πρώτη επιλογή: η ώρα της χώρας όπου γίνεται το τουρνουά.
      ...(venueTimezoneName
        ? [
            {
              label: "Χώρα διεξαγωγής / Venue",
              options: [
                {
                  value: `zone:${venueTimezoneName}`,
                  label: venueTimezoneName,
                },
              ],
            },
          ]
        : []),
      {
        label: "GMT (UTC)",
        options: Array.from({ length: 27 }, (_, index) => {
          const hours = index - 12;
          return {
            value: String(hours * 60),
            label: formatGmtOffsetLabel(hours * 60),
          };
        }),
      },
      {
        label: "Πόλεις / Cities",
        options: [
          "Europe/Athens",
          "Europe/Brussels",
          "Europe/London",
          "Europe/Paris",
          "Europe/Berlin",
          "Europe/Madrid",
          "Europe/Lisbon",
          "Europe/Rome",
          "Europe/Vienna",
          "Europe/Amsterdam",
          "Europe/Stockholm",
          "Europe/Copenhagen",
          "Europe/Prague",
          "Europe/Warsaw",
          "Europe/Zurich",
          "Europe/Istanbul",
          "Asia/Seoul",
          "Asia/Tokyo",
          "Asia/Ho_Chi_Minh",
          "Asia/Bangkok",
          "America/New_York",
          "America/Chicago",
          "America/Los_Angeles",
          "America/Bogota",
          "America/Sao_Paulo",
          "America/Mexico_City",
          "Africa/Cairo",
          "Asia/Dubai",
          "Australia/Sydney",
        ]
          .filter((zoneName) => zoneName !== venueTimezoneName)
          .map((zoneName) => ({
            value: `zone:${zoneName}`,
            label: zoneName,
          })),
      },
    ],
    [venueTimezoneName],
  );

  const selectedZoneName =
    selectedTimezone?.kind === "zone" ? selectedTimezone.zoneName : null;
  const selectedOffsetMinutes =
    selectedTimezone?.kind === "offset" ? selectedTimezone.offsetMinutes : null;
  // User choice wins; with no choice the event's own zone/offset is used.
  const effectiveTimezoneName =
    selectedTimezone === null
      ? (venueTimezoneName ?? eventTimezoneName)
      : selectedZoneName;
  const effectiveTimezoneOffset =
    selectedTimezone === null ? eventTimezoneOffsetMinutes : selectedOffsetMinutes;
  const timezoneSelectValue =
    effectiveTimezoneName !== null
      ? `zone:${effectiveTimezoneName}`
      : String(effectiveTimezoneOffset ?? 180);
  const handleTimezoneChange = (raw: string) => {
    if (raw.startsWith("zone:")) {
      const zoneName = raw.slice(5);
      if (zoneName) setSelectedTimezone({ kind: "zone", zoneName });
    } else {
      setSelectedTimezone({ kind: "offset", offsetMinutes: Number(raw) });
    }
  };

  const playerProfileHref = (playerId: string, playerName: string) =>
    buildTournamentPlayerProfileHref(
      embedded,
      playerId,
      playerName,
      tournamentContextSlug,
    );

  const timetablePhaseTabs = useMemo<TimetablePhaseTab[]>(() => {
    if (timetableViewMode !== "matches") return [];

    const stageOrderByDocumentId = new Map(
      eventStages.map((stage, index) => [
        stage.documentId,
        stage.order ?? index,
      ]),
    );
    const tabsByKey = new Map<string, TimetablePhaseTab>();
    let allCount = 0;

    timetableSlots.forEach((slot, index) => {
      if (slot.slotType === "training") return;
      allCount += 1;

      const key = getTimetablePhaseKey(slot);
      const existing = tabsByKey.get(key);
      if (existing) {
        existing.count += 1;
        return;
      }

      tabsByKey.set(key, {
        key,
        label: getTimetablePhaseLabel(slot),
        count: 1,
        order:
          slot.stageDocumentId && stageOrderByDocumentId.has(slot.stageDocumentId)
            ? stageOrderByDocumentId.get(slot.stageDocumentId)!
            : 10_000 + index,
        firstSlotIndex: index,
      });
    });

    if (allCount === 0) return [];

    const phaseTabs = [...tabsByKey.values()].sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      if (a.firstSlotIndex !== b.firstSlotIndex) {
        return a.firstSlotIndex - b.firstSlotIndex;
      }
      return a.label.localeCompare(b.label);
    });

    return [
      {
        key: ALL_TIMETABLE_PHASE_KEY,
        label: "All",
        count: allCount,
        order: -1,
        firstSlotIndex: -1,
      },
      ...phaseTabs,
    ];
  }, [eventStages, timetableSlots, timetableViewMode]);

  useEffect(() => {
    if (timetableViewMode !== "matches") {
      setActiveTimetablePhaseKey(ALL_TIMETABLE_PHASE_KEY);
      return;
    }

    setActiveTimetablePhaseKey((current) => {
      const hasCurrent = timetablePhaseTabs.some((tab) => tab.key === current);
      if (hasCurrent && current !== ALL_TIMETABLE_PHASE_KEY) return current;
      return timetablePhaseTabs[1]?.key ?? ALL_TIMETABLE_PHASE_KEY;
    });
  }, [timetablePhaseTabs, timetableViewMode]);

  const visibleTimetableSlots = useMemo(() => {
    /*
     * ΗΜΕΡΟΜΗΝΙΑ ΣΤΟ TIME TABLE: «12/11» ή «12/11-14/11» κρατά μόνο τις γραμμές εκείνης της
     * μέρας/διαστήματος. Ό,τι άλλο γράφει ο χρήστης συνεχίζει να ψάχνεται ως κείμενο, άρα
     * «12/11 Παπαδόπουλος» δουλεύει κανονικά.
     */
    const dateSearch = extractDateSearch(timetableSearchQuery);
    const trimmedQuery = normalizeLookupText(dateSearch ? dateSearch.rest : timetableSearchQuery);
    const matchesDate = (slot: { date?: string | null; dateTime?: string | null }): boolean => {
      if (!dateSearch) return true;
      const day = isoDayOf(slot.date) ?? isoDayOf(slot.dateTime);
      return dayInWindows(day, dateSearch.windows);
    };
    if (timetableViewMode === "training") {
      return timetableSlots.filter((slot) => {
        if (slot.slotType !== "training") return false;
        if (!matchesDate(slot)) return false;
        if (!trimmedQuery) return true;
        const haystack = [
          slot.title,
          slot.subtitle,
          slot.description,
          slot.trainingPlayerName,
          slot.stageTitle,
          slot.customStageLabel,
          slot.tableLabel,
        ]
          .map((value) => normalizeLookupText(value))
          .filter(Boolean)
          .join(" ");
        return haystack.includes(trimmedQuery);
      });
    }
    return timetableSlots.filter((slot) => {
      if (slot.slotType === "training") return false;
      if (!matchesDate(slot)) return false;
      if (
        activeTimetablePhaseKey !== ALL_TIMETABLE_PHASE_KEY &&
        getTimetablePhaseKey(slot) !== activeTimetablePhaseKey
      ) {
        return false;
      }
      if (!trimmedQuery) return true;
      const placeholder =
        typeof slot.metadata?.placeholderLabel === "string"
          ? slot.metadata.placeholderLabel
          : "";
      const groupNumber =
        typeof slot.groupNumber === "number" && Number.isFinite(slot.groupNumber)
          ? String(slot.groupNumber)
          : "";
      const matchNumber =
        typeof slot.matchNumber === "number" && Number.isFinite(slot.matchNumber)
          ? String(slot.matchNumber)
          : "";
      const haystack = [
        slot.title,
        slot.subtitle,
        slot.description,
        slot.matchLabel,
        slot.stageTitle,
        slot.customStageLabel,
        slot.matchPlayer1Name,
        slot.matchPlayer1Country,
        slot.matchPlayer2Name,
        slot.matchPlayer2Country,
        slot.tableLabel,
        placeholder,
        groupNumber,
        groupNumber ? `group ${groupNumber}` : "",
        groupNumber ? `g${groupNumber}` : "",
        matchNumber,
        matchNumber ? `match ${matchNumber}` : "",
      ]
        .map((value) => normalizeLookupText(value))
        .filter(Boolean)
        .join(" ")
        .trim();
      return haystack.includes(trimmedQuery);
    });
  }, [
    activeTimetablePhaseKey,
    timetableSearchQuery,
    timetableSlots,
    timetableViewMode,
  ]);

  const stageMatchGroups = useMemo<Record<string, StageMatchGroup[]>>(
    () =>
      eventStages.reduce<Record<string, StageMatchGroup[]>>((acc, stage) => {
        acc[stage.documentId] = buildStageMatchGroups(stage.groups);
        acc[stage.id] = acc[stage.documentId];
        return acc;
      }, {}),
    [eventStages],
  );
  const liveCards = useMemo(
    () =>
      presentedEventLiveSessions.filter(
        (session) =>
          session.state?.isRunning ||
          session.sessionStatus === "in_progress",
      ),
    [presentedEventLiveSessions],
  );
  const tournamentVideoSessions = useMemo<LiveVideoDrawerSession[]>(
    () =>
      liveCards.reduce<LiveVideoDrawerSession[]>((acc, session) => {
        const liveVideos = normalizeLiveVideoEntries(
          session.liveVideos ?? session.state?.liveVideos,
        );
        acc.push({
          sessionId: session.sessionId,
          screenId: session.screenId ?? session.screenIdentifier ?? null,
          title:
            session.state?.tournamentName?.trim() ||
            summary.title ||
            "Live match",
          subtitle:
            [session.state?.stageName, session.state?.groupName, session.state?.tableName]
              .filter(Boolean)
              .join(" / ") || null,
          playerAName: session.state?.playerAName ?? session.player1Name ?? null,
          playerBName: session.state?.playerBName ?? session.player2Name ?? null,
          playerACountry: session.state?.playerACountry ?? null,
          playerBCountry: session.state?.playerBCountry ?? null,
          scoreA: session.state?.scoreA ?? null,
          scoreB: session.state?.scoreB ?? null,
          runA: session.state?.liveRunA ?? session.state?.runA ?? null,
          runB: session.state?.liveRunB ?? session.state?.runB ?? null,
          avgFormattedA: session.state?.avgFormattedA ?? null,
          avgFormattedB: session.state?.avgFormattedB ?? null,
          accPercentA: session.state?.accPercentA ?? null,
          accPercentB: session.state?.accPercentB ?? null,
          bestRunA: session.state?.bestRunA ?? null,
          bestRunB: session.state?.bestRunB ?? null,
          bestRun2A: session.state?.bestRun2A ?? null,
          bestRun2B: session.state?.bestRun2B ?? null,
          inningsCount: session.state?.inningsCount ?? null,
          inningsDetail: session.state?.inningsDetail ?? undefined,
          current: session.state?.current,
          liveVideos,
        });
        return acc;
      }, []),
    [liveCards, summary.title],
  );

  const videoDrawerOpen = liveCards.length > 0;
  const mobileVideoDrawerSessionId =
    videoDrawerSessionId ?? tournamentVideoSessions[0]?.sessionId ?? null;
  const mobileVideoDrawerVideoId =
    videoDrawerVideoId ??
    tournamentVideoSessions.find(
      (session) => session.sessionId === mobileVideoDrawerSessionId,
    )?.liveVideos[0]?.videoId ??
    null;
  const videoDrawerShellStyle = videoDrawerOpen
    ? ({
        width: "min(1680px, calc(100vw - 48px))",
        maxWidth: "100%",
      } as React.CSSProperties)
    : undefined;

  const scrollMobileVideoDrawerIntoView = useCallback(() => {
    if (typeof window === "undefined" || isWideDesktop) return;
    const panel = mobileVideoDrawerRef.current;
    if (!panel) return;
    window.requestAnimationFrame(() => {
      const top = Math.max(0, panel.getBoundingClientRect().top + window.scrollY - 20);
      window.scrollTo({ top, behavior: "smooth" });
    });
  }, [isWideDesktop]);

  useEffect(() => {
    if (!videoDrawerSessionId) return;
    scrollMobileVideoDrawerIntoView();
  }, [scrollMobileVideoDrawerIntoView, videoDrawerSessionId]);

  const handleOpenLiveVideos = useCallback(
    (
      session: EventLiveSession,
      origin?: { left: number; top: number; width: number; height: number } | null,
    ) => {
      const liveVideos = normalizeLiveVideoEntries(
        session.liveVideos ?? session.state?.liveVideos,
      );
      setVideoDrawerSessionId(session.sessionId);
      setVideoDrawerVideoId(liveVideos[0]?.videoId ?? null);
      setVideoDrawerLaunchOrigin(origin ?? null);
      skipNextLiveTopScrollRef.current = true;
      scrollMobileVideoDrawerIntoView();
    },
    [scrollMobileVideoDrawerIntoView],
  );

  useEffect(() => {
    if (activeView !== "live") return;
    if (highlightedLiveSessionId) return;
    if (typeof window === "undefined") return;
    if (window.innerWidth >= 768) return;
    if (skipNextLiveTopScrollRef.current) {
      skipNextLiveTopScrollRef.current = false;
      return;
    }

    const scrollToLiveTop = () => {
      liveContentRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      window.setTimeout(() => {
        window.scrollBy({ top: -88, behavior: "smooth" });
      }, 40);
    };

    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(scrollToLiveTop);
    });
    const timeout = window.setTimeout(scrollToLiveTop, 120);

    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, [activeView, highlightedLiveSessionId, liveCards.length]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(min-width: 1280px)");
    const update = () => setIsWideDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const update = () => {
      setShowBackToTopButton(window.scrollY > 640);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  const groupPopoverBySessionId = useMemo(() => {
    const result = new Map<string, GroupPopoverData>();

    const buildNameKeys = (
      a: string | null | undefined,
      b: string | null | undefined,
    ) => {
      const left = normalizeNameForMatch(a);
      const right = normalizeNameForMatch(b);
      if (!left || !right) return [];
      return [[left, right].sort().join("::")];
    };

    const findByNames = (session: EventLiveSession) => {
      const pairNameKeys = new Set<string>([
        ...buildNameKeys(session.player1Name, session.player2Name),
        ...buildNameKeys(
          session.state?.playerAName,
          session.state?.playerBName,
        ),
      ]);
      const sessionFragments = new Set<string>([
        ...buildNameFragments(session.player1Name),
        ...buildNameFragments(session.player2Name),
        ...buildNameFragments(session.state?.playerAName),
        ...buildNameFragments(session.state?.playerBName),
      ]);

      for (const stage of eventStages) {
        const groupedMatches = stageMatchGroups[stage.documentId] ?? [];
        for (const group of groupedMatches) {
          const hit = group.matches.find((match) => {
            const candidateKeys = new Set<string>([
              ...buildNameKeys(match.top.player.name, match.bottom.player.name),
              ...buildNameKeys(
                match.top.player.nativeName,
                match.bottom.player.nativeName,
              ),
              ...buildNameKeys(
                match.top.player.name || match.top.player.nativeName,
                match.bottom.player.name || match.bottom.player.nativeName,
              ),
            ]);
            for (const key of candidateKeys) {
              if (pairNameKeys.has(key)) return true;
            }
            if (sessionFragments.size > 0) {
              const candidateFragments = new Set<string>([
                ...buildNameFragments(match.top.player.name),
                ...buildNameFragments(match.bottom.player.name),
                ...buildNameFragments(match.top.player.nativeName),
                ...buildNameFragments(match.bottom.player.nativeName),
              ]);
              let overlap = 0;
              for (const fragment of candidateFragments) {
                if (sessionFragments.has(fragment)) overlap += 1;
              }
              if (overlap >= 2) return true;
            }
            return false;
          });
          if (hit) {
            return createGroupPopoverData(stage, group, [session]);
          }
        }
      }

      return null;
    };

    liveCards.forEach((session) => {
      let popover: GroupPopoverData | null = null;
      if (session.eventStageId && session.groupNumber != null) {
        const groupedMatches = stageMatchGroups[session.eventStageId] ?? [];
        const group =
          groupedMatches.find(
            (entry) => entry.number === session.groupNumber,
          ) ?? null;
        if (group) {
          const stage =
            eventStages.find((entry) => entry.documentId === session.eventStageId) ??
            null;
          if (stage) {
            popover = createGroupPopoverData(
              stage,
              group,
              liveCards.filter(
                (entry) =>
                  entry.eventStageId === session.eventStageId &&
                  entry.groupNumber === session.groupNumber,
              ),
            );
          }
        }
      }

      if (!popover) {
        popover = findByNames(session);
      }

      if (popover) {
        result.set(session.sessionId, popover);
      }
    });

    return result;
  }, [eventStages, liveCards, stageMatchGroups]);

  useEffect(() => {
    if (!highlightItem) return;
    const recentlyClosed = lastClosedHighlightRef.current;
    if (
      recentlyClosed &&
      Date.now() - recentlyClosed.at < 1200 &&
      (recentlyClosed.sessionId === highlightItem.sessionId ||
        (recentlyClosed.screenId &&
          recentlyClosed.screenId === highlightItem.screenId))
    ) {
      return;
    }
    const fresh =
      liveCards.find((x) => x.sessionId === highlightItem.sessionId) ??
      liveCards.find(
        (x) => x.screenId && x.screenId === highlightItem.screenId,
      );
    if (!fresh) return;
    const nextHighlightItem = buildHighlightItem(fresh as any);
    if (
      getHighlightItemSignature(highlightItem) ===
      getHighlightItemSignature(nextHighlightItem)
    ) {
      return;
    }
    setHighlightItem(nextHighlightItem);
  }, [buildHighlightItem, getHighlightItemSignature, liveCards, highlightItem]);

  const handleCardClick = (session: EventLiveSession) => {
    if (Date.now() - lastModalCloseAtRef.current < 250) return;
    lastClosedHighlightRef.current = null;
    setHoveredGroupSessionId(null);
    setOpenGroupSessionId(null);
    if (isWideDesktop) {
      const liveVideos = normalizeLiveVideoEntries(
        session.liveVideos ?? session.state?.liveVideos,
      );
      setVideoDrawerSessionId(session.sessionId);
      setVideoDrawerVideoId(liveVideos[0]?.videoId ?? null);
    }
    window.setTimeout(() => {
      setHighlightItem(buildHighlightItem(session));
    }, 0);
  };

  const handleInlineCardExpandedChange = (
    expanded: boolean,
    sessionId: string,
  ) => {
    if (!expanded && openGroupSessionId === sessionId) {
      setOpenGroupSessionId(null);
    }
    setExpandedLiveSessionIds((prev) => {
      const next = new Set(prev);
      if (expanded) next.add(sessionId);
      else next.delete(sessionId);
      return next;
    });
  };

  useEffect(() => {
    setExpandedLiveSessionIds((prev) => {
      const valid = new Set([
        ...liveCards.map((session) => session.sessionId),
        ...externalLiveTableSessions.map((session) => session.sessionId),
      ]);
      const next = new Set<string>();
      prev.forEach((sessionId) => {
        if (valid.has(sessionId)) next.add(sessionId);
      });
      return next;
    });
  }, [externalLiveTableSessions, liveCards]);

  const toggleGroupPopover = (sessionId: string) => {
    const targetSession = liveCards.find((session) => session.sessionId === sessionId);
    if (targetSession && isWideDesktop) {
      const liveVideos = normalizeLiveVideoEntries(
        targetSession.liveVideos ?? targetSession.state?.liveVideos,
      );
      if (liveVideos.length === 0) {
        setVideoDrawerSessionId(targetSession.sessionId);
        setVideoDrawerVideoId(null);
      }
    }
    const willOpen = openGroupSessionId !== sessionId;
    if (!willOpen) {
      setOpenGroupSessionId(null);
      return;
    }
    setOpenGroupSessionId(null);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        setOpenGroupSessionId(sessionId);
      });
    } else {
      setOpenGroupSessionId(sessionId);
    }
  };

  const switchToLive = () => {
    if (activeView === "tournament") {
      tournamentScrollYRef.current = window.scrollY;
    }
    setActiveView("live");
  };

  const switchToTournament = () => {
    if (
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    if (tournamentScrollYRef.current !== null) {
      pendingTournamentRestoreYRef.current = tournamentScrollYRef.current;
    }
    setTournamentPanelMode("stages");
    setActiveView("tournament");
  };

  const openFinalStandings = () => {
    clearDeepLinkStageParams();
    if (finalStageDocumentId) {
      setSelectedStageDocumentId(finalStageDocumentId);
    }
    void refreshFinalResults();
    if (
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
    if (tournamentScrollYRef.current !== null) {
      pendingTournamentRestoreYRef.current = tournamentScrollYRef.current;
    }
    setTournamentPanelMode("finals");
    setActiveView("tournament");
    window.setTimeout(() => {
      tournamentContentRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 80);
  };

  const handleHighlightClose = () => {
    lastModalCloseAtRef.current = Date.now();
    lastClosedHighlightRef.current = {
      sessionId: highlightItem?.sessionId,
      screenId: highlightItem?.screenId,
      at: Date.now(),
    };
    setHoveredGroupSessionId(null);
    setOpenGroupSessionId(null);
    setSuppressLiveGridClicks(true);
    setHighlightItem(null);
    window.setTimeout(() => {
      setSuppressLiveGridClicks(false);
    }, 400);
  };

  const ageSortButtonLabel =
    participantSortMode === "age"
      ? participantAgeDirection === "asc"
        ? "Age asc"
        : "Age desc"
      : "Sort by age";

  const handleAgeSortClick = () => {
    if (participantSortMode !== "age") {
      setParticipantSortMode("age");
      setParticipantAgeDirection("asc");
      return;
    }
    if (participantAgeDirection === "asc") {
      setParticipantAgeDirection("desc");
      return;
    }
    setParticipantSortMode("registration");
    setParticipantAgeDirection("asc");
  };

  const handleRankingSortClick = () => {
    if (participantSortMode !== "ranking") {
      setParticipantSortMode("ranking");
      setParticipantRankingDirection("asc");
      return;
    }
    if (participantRankingDirection === "asc") {
      setParticipantRankingDirection("desc");
      return;
    }
    setParticipantSortMode("registration");
    setParticipantRankingDirection("asc");
  };

  const rankingSortButtonLabel =
    participantSortMode === "ranking"
      ? participantRankingDirection === "asc"
        ? "Ranking asc"
        : "Ranking desc"
      : "Ranking order";

  const mainContent =
    activeView === "tournament" ? (
      tournamentPanelMode === "participants" ? (
        <section className="rounded-[32px] border border-slate-200 bg-white p-3 shadow-[0_22px_80px_rgba(15,23,42,0.08)] sm:p-8">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                  Participants
                </div>
                <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                  Registered players
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  {participantSortMode === "age"
                    ? "Sorted by age."
                    : participantSortMode === "ranking"
                      ? "Sorted by the current ranking order of the linked series."
                      : "Listed in the same order they were registered for this event."}
                </p>
              </div>
              {(isYouthTournament || isSeriesTournament) ? (
                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  {isYouthTournament ? (
                    <button
                      type="button"
                      onClick={handleAgeSortClick}
                      className={`inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-semibold transition ${
                        participantSortMode === "age"
                          ? "border-cyan-300 bg-cyan-50 text-cyan-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {ageSortButtonLabel}
                    </button>
                  ) : null}
                  {isSeriesTournament ? (
                    <button
                      type="button"
                      onClick={handleRankingSortClick}
                      className={`inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-semibold transition ${
                        participantSortMode === "ranking"
                          ? "border-cyan-300 bg-cyan-50 text-cyan-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {rankingSortButtonLabel}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            {participantsWithSeriesData.length > 0 ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-0 flex-1 sm:max-w-sm">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="M20 20l-3.5-3.5" />
                  </svg>
                  <input
                    type="search"
                    value={participantSearchQuery}
                    onChange={(event) => setParticipantSearchQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setParticipantSearchQuery("");
                    }}
                    placeholder="Search player or country"
                    aria-label="Search participants"
                    className="min-h-11 w-full rounded-full border border-slate-200 bg-white pl-11 pr-10 text-sm font-semibold text-slate-900 outline-none transition focus:border-cyan-300 focus:ring-4 focus:ring-cyan-100"
                  />
                  {participantSearchQuery ? (
                    <button
                      type="button"
                      onClick={() => setParticipantSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-3 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-600 transition hover:bg-slate-200"
                    >
                      ✕
                    </button>
                  ) : null}
                </div>
                {participantSearchTokens.length > 0 ? (
                  <span className="text-xs font-semibold text-slate-500">
                    {searchedTournamentParticipants.length} of {participantsWithSeriesData.length}
                  </span>
                ) : null}
              </div>
            ) : null}
            {participantsWithSeriesData.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-6 text-sm text-slate-600">
                No participants have been published yet.
              </div>
            ) : visibleTournamentParticipants.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-6 text-sm text-slate-600">
                No player matches “{participantSearchQuery.trim()}”.{" "}
                <button
                  type="button"
                  onClick={() => setParticipantSearchQuery("")}
                  className="font-semibold text-cyan-700 underline-offset-2 transition hover:underline"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-sm">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="px-5 py-3 text-left font-semibold">Player</th>
                        <th className="px-4 py-3 text-left font-semibold">Country</th>
                        {isYouthTournament ? (
                          <th className="px-4 py-3 text-left font-semibold">Age</th>
                        ) : null}
                        {isSeriesTournament ? (
                          <th className="px-4 py-3 text-left font-semibold">Series Pts</th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleTournamentParticipants.map((player, index) => {
                        const flagSrc = getCountryFlagCdnUrl(player.country, 40);
                        const youthAgeLabel = isYouthTournament
                          ? formatAgeYearsMonths(player.birthDate, summary.startDate)
                          : null;
                        return (
                          <tr
                            key={player.id}
                            className="border-t border-slate-200 bg-white text-slate-700"
                          >
                            <td className="px-5 py-3 align-middle">
                              <div className="flex items-center gap-3">
                                <span className="inline-flex h-7 w-7 flex-none items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700">
                                  {index + 1}
                                </span>
                                {player.photoUrl ? (
                                  <img
                                    src={player.photoUrl}
                                    alt={player.name}
                                    className="h-9 w-9 flex-none rounded-full border border-slate-200 object-cover"
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="h-9 w-9 flex-none rounded-full border border-slate-200 bg-slate-100"
                                  />
                                )}
                                {player.documentId ? (
                                  <Link
                                    href={playerProfileHref(player.documentId, player.name)}
                                    className="font-semibold text-slate-950 transition hover:text-cyan-700"
                                  >
                                    {player.name}
                                  </Link>
                                ) : (
                                  <span className="font-semibold text-slate-950">{player.name}</span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <span className="inline-flex items-center gap-2">
                                {flagSrc ? (
                                  <img
                                    src={flagSrc}
                                    alt={player.country || "flag"}
                                    className="h-3.5 w-5 rounded-[2px] object-cover"
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : null}
                                <span>{player.country || "-"}</span>
                              </span>
                            </td>
                            {isYouthTournament ? (
                              <td className="whitespace-nowrap px-4 py-3 align-middle">
                                <span className="font-semibold text-slate-950">
                                  {youthAgeLabel || "-"}
                                </span>
                              </td>
                            ) : null}
                            {isSeriesTournament ? (
                              <td className="px-4 py-3 align-middle">
                                <span className="font-semibold text-slate-950">
                                  {player.seriesTotalPoints}
                                </span>
                              </td>
                            ) : null}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : tournamentPanelMode === "info" ? (
        <section className="rounded-[32px] border border-slate-200 bg-white p-3 shadow-[0_22px_80px_rgba(15,23,42,0.08)] sm:p-8">
          <div className="flex flex-col gap-4">
            <div>
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                Event Info
              </div>
              <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                Tournament details
              </h2>
            </div>
            {hasInfoDescription ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Description
                </div>
                <div className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">
                  <RichDescription value={summary.description} />
                </div>
              </div>
            ) : null}
            {/* Χάρτης τοποθεσίας + δομημένες πληροφορίες (event_info) — πάνω από τα πεδία. */}
            <TournamentInfoPanel summary={summary} />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[
                { label: "Tournament", value: summary.title || "-" },
                { label: "Season", value: resolveTournamentSeasonLabel(summary) || "-" },
                { label: "Game type", value: summary.gameType || "-" },
                { label: "Schedule", value: scheduleLabel || "To be announced" },
                { label: "Venue", value: summary.venueName || summary.clubName || "-" },
                {
                  label: "Location",
                  value:
                    [summary.venueCity || summary.clubCity, summary.venueCountry || summary.clubCountry]
                      .filter(Boolean)
                      .join(", ") || "-",
                },
                { label: "Organizer", value: summary.organizerType || "-" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {item.label}
                  </div>
                  <div className="mt-2 text-sm font-semibold text-slate-950">{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : tournamentPanelMode === "gallery" ? (
        <>
        <section className="rounded-[32px] border border-slate-200 bg-white px-3 py-10 shadow-[0_22px_80px_rgba(15,23,42,0.08)] sm:px-8 sm:py-12">
          <div className="flex flex-col gap-8">
            <div className={hasGalleryContent ? "max-w-3xl" : "mx-auto max-w-2xl text-center"}>
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                Photo Gallery
              </div>
              <h2 className="mt-6 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
                {hasGalleryContent ? `Moments from ${summary.title}` : "Coming soon"}
              </h2>
              <p className="mt-4 text-sm text-slate-600 sm:text-base">
                {hasGalleryContent ? (
                  <>
                    Photos and videos uploaded by the event organizers.
                    <br />
                    Free to download and use with credit to CEB.
                  </>
                ) : (
                  `The photo gallery for ${summary.title} is being prepared.`
                )}
              </p>
            </div>
            {hasGalleryContent && activeGallerySection ? (
                <div className="space-y-5">
                  <div className="grid gap-3 md:grid-cols-[auto_minmax(220px,360px)_auto] md:items-center">
                    <button
                      type="button"
                      onClick={() => setActiveGallerySectionKey(null)}
                      className="inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-950 md:justify-self-start"
                    >
                      Back to folders
                    </button>
                    <div
                      className="relative"
                      onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) {
                          setGalleryFolderMenuOpen(false);
                        }
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setGalleryFolderMenuOpen((open) => !open)}
                        className="flex h-11 w-full items-center justify-between gap-3 rounded-full border border-slate-200 bg-white px-4 text-left shadow-[0_10px_28px_rgba(15,23,42,0.08)] outline-none transition hover:border-slate-300 hover:shadow-[0_14px_34px_rgba(15,23,42,0.11)] focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                        aria-label="Select gallery folder"
                        aria-expanded={galleryFolderMenuOpen}
                      >
                        <span className="min-w-0 truncate text-xs font-black uppercase tracking-[0.18em] text-slate-950">
                          {activeGallerySection.title}
                        </span>
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-950 text-[10px] font-black text-white">
                          <span className="h-2 w-2 rotate-45 border-b-2 border-r-2 border-white" />
                        </span>
                      </button>
                      {galleryFolderMenuOpen ? (
                        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-2xl border border-slate-200 bg-white py-2 shadow-[0_22px_60px_rgba(15,23,42,0.18)]">
                          {gallerySections.map((section) => {
                            const selected = section.key === activeGallerySection.key;
                            return (
                              <button
                                key={section.key}
                                type="button"
                                onClick={() => {
                                  setActiveGallerySectionKey(section.key);
                                  setGalleryFolderMenuOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-bold uppercase tracking-[0.14em] transition ${
                                  selected
                                    ? "bg-slate-950 text-white"
                                    : "text-slate-700 hover:bg-slate-50 hover:text-slate-950"
                                }`}
                              >
                                <span className="min-w-0 truncate">{section.title}</span>
                                <span className={selected ? "text-white/70" : "text-slate-400"}>
                                  {section.videos.length} / {section.images.length}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 md:justify-self-end">
                      {posterDownloadHref ? (
                        <a
                          href={posterDownloadHref}
                          className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-slate-800"
                        >
                          Download poster
                        </a>
                      ) : null}
                      <div className="rounded-full bg-slate-100 px-3 py-1 text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                        {activeGallerySection.videos.length} videos / {activeGallerySection.images.length} photos
                      </div>
                    </div>
                  </div>
                  <div className="overflow-hidden rounded-[30px] border border-slate-200 bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] shadow-[0_18px_50px_rgba(15,23,42,0.06)]">
                    <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-4">
                      <div className="truncate text-sm font-semibold text-slate-700">
                        Photo Gallery / {activeGallerySection.title}
                      </div>
                    </div>
                    <div className="space-y-8 px-5 py-5 sm:px-6 sm:py-6">
                      {activeGallerySection.videos.length > 0 ? (
                        <div className="space-y-3">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                            Videos
                          </div>
                          <div className="grid gap-5 xl:grid-cols-2">
                            {activeGallerySection.videos.map((video, index) => {
                              const isExpanded = expandedGalleryVideoIds.has(video.id);
                              const youtubeThumbnailUrl =
                                video.kind === "youtube" && video.videoId
                                  ? `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`
                                  : null;
                              return (
                                <article
                                  key={`explorer-video-${video.id}`}
                                  className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm"
                                >
                                  <div className="aspect-video bg-slate-950">
                                    {video.kind === "youtube" && video.videoId ? (
                                      isExpanded ? (
                                        <iframe
                                          src={`https://www.youtube.com/embed/${video.videoId}?rel=0&autoplay=1`}
                                          title={video.title || `Tournament video ${index + 1}`}
                                          className="h-full w-full"
                                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                          allowFullScreen
                                        />
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedGalleryVideoIds((current) => {
                                              const next = new Set(current);
                                              next.add(video.id);
                                              return next;
                                            })
                                          }
                                          className="group relative block h-full w-full overflow-hidden text-left"
                                          aria-label={video.title || `Play tournament video ${index + 1}`}
                                        >
                                          {youtubeThumbnailUrl ? (
                                            <img
                                              src={youtubeThumbnailUrl}
                                              alt={video.title || `Tournament video ${index + 1}`}
                                              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                                              loading="lazy"
                                              referrerPolicy="no-referrer"
                                            />
                                          ) : (
                                            <div className="flex h-full items-center justify-center text-sm font-semibold text-slate-400">
                                              Video preview unavailable
                                            </div>
                                          )}
                                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-slate-950/20" />
                                          <div className="absolute inset-0 flex items-center justify-center">
                                            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-white/92 text-slate-950 shadow-[0_18px_40px_rgba(15,23,42,0.25)] transition group-hover:scale-105">
                                              <span className="ml-1 text-2xl">Play</span>
                                            </span>
                                          </div>
                                          <div className="absolute bottom-4 left-4 rounded-full bg-slate-950/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
                                            Load video
                                          </div>
                                        </button>
                                      )
                                    ) : video.kind === "soop" && video.soopUrl ? (
                                      <iframe
                                        src={video.soopUrl}
                                        title={video.title || `SOOP video ${index + 1}`}
                                        className="h-full w-full"
                                        allow="autoplay; fullscreen; picture-in-picture"
                                        allowFullScreen
                                      />
                                    ) : video.fileUrl ? (
                                      <video
                                        src={video.fileUrl}
                                        controls
                                        playsInline
                                        preload="metadata"
                                        className="h-full w-full"
                                      />
                                    ) : (
                                      <div className="flex h-full items-center justify-center text-sm font-semibold text-slate-400">
                                        Video unavailable
                                      </div>
                                    )}
                                  </div>
                                  <div className="space-y-2 px-5 py-4">
                                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                      {video.kind === "youtube"
                                        ? `YouTube video ${index + 1}`
                                        : video.kind === "soop"
                                          ? `SOOP video ${index + 1}`
                                        : formatGalleryCapturedAt(video.createdAt) || "Uploaded video"}
                                    </div>
                                    <div className="text-base font-bold text-slate-950">
                                      {video.title || "Tournament video"}
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                      {activeGallerySection.images.length > 0 ? (
                        <div className="space-y-3">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                            Photos
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {visibleActiveGalleryImages.map((image, index) => {
                              const lightboxIndex = flatGalleryImages.findIndex(
                                (entry) =>
                                  entry.id === image.id &&
                                  entry.mediaId === image.mediaId &&
                                  entry.sectionTitle === activeGallerySection.title,
                              );

                              return (
                                <button
                                  key={`explorer-photo-${activeGallerySection.key}-${image.id}-${index}`}
                                  type="button"
                                  onClick={() =>
                                    setSelectedGalleryImageIndex(
                                      lightboxIndex >= 0 ? lightboxIndex : null,
                                    )
                                  }
                                  className="group overflow-hidden rounded-[28px] border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-[0_20px_60px_rgba(15,23,42,0.12)]"
                                >
                                  <div className="aspect-[4/3] overflow-hidden bg-slate-200">
                                    {image.previewUrl ? (
                                      <img
                                        src={image.previewUrl}
                                        alt={image.alt || image.name}
                                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                                        loading="lazy"
                                        decoding="async"
                                      />
                                    ) : (
                                      <div className="flex h-full items-center justify-center text-sm font-semibold text-slate-400">
                                        No preview
                                      </div>
                                    )}
                                  </div>
                                  <div className="space-y-2 px-5 py-4">
                                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                                      Photo {index + 1}
                                    </div>
                                    <div className="line-clamp-2 text-base font-bold text-slate-950">
                                      {image.caption || image.alt || image.name}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          {hasMoreActiveGalleryImages ? (
                            <div
                              ref={galleryLoadMoreRef}
                              className="flex justify-center pt-2"
                              aria-hidden="true"
                            >
                              <div className="h-2 w-2 rounded-full bg-slate-300" />
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            {hasGalleryContent && !activeGallerySection ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      Browse by folder
                    </div>
                    <div className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      {gallerySections.length} folders
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {gallerySections.map((section) => {
                      const folderPreview =
                        section.images[0]?.previewUrl ||
                        section.images[0]?.originalUrl ||
                        null;
                      return (
                        <button
                          key={`folder-${section.key}`}
                          type="button"
                          onClick={() => setActiveGallerySectionKey(section.key)}
                          className="group relative flex min-h-[320px] flex-col overflow-hidden rounded-[36px] border border-slate-200 bg-[linear-gradient(180deg,#ffffff_0%,#fdfcf8_100%)] px-7 pb-8 pt-7 text-left transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_18px_45px_rgba(15,23,42,0.08)]"
                        >
                          <div className="relative mb-6 h-[190px]">
                            <div
                              aria-hidden="true"
                              className="absolute left-[18%] right-[18%] top-[62px] h-[76px] overflow-hidden rounded-[22px]"
                            >
                              {folderPreview ? (
                                <>
                                  <img
                                    src={folderPreview}
                                    alt=""
                                    className="h-full w-full object-cover opacity-24 transition duration-300 group-hover:scale-[1.03]"
                                    loading="lazy"
                                  />
                                  <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.18),rgba(255,255,255,0.05))]" />
                                </>
                              ) : (
                                <div className="h-full w-full bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_100%)]" />
                              )}
                            </div>
                            <img
                              aria-hidden="true"
                              src="/icons%20webp/folder-1485.svg"
                              alt=""
                              className="absolute left-[9%] right-[9%] top-3 h-[166px] w-[82%] object-contain drop-shadow-[0_14px_24px_rgba(15,23,42,0.06)]"
                              loading="lazy"
                            />
                          </div>
                          <div className="mt-auto space-y-2">
                            <div className="text-base font-black tracking-tight text-slate-950">
                              {section.title}
                            </div>
                            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                              {section.images.length} photos / {section.videos.length} videos
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            {false && gallerySections.map((section) => (
              <div
                key={section.key}
                className={section.key === activeGallerySection?.key ? "space-y-4" : "hidden"}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h3 className="text-lg font-black tracking-tight text-slate-950 sm:text-xl">
                      {section.title}
                    </h3>
                  </div>
                  <div className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                    {section.images.length} photos / {section.videos.length} videos
                  </div>
                </div>

                {section.videos.length > 0 ? (
                  <div className="grid gap-5 xl:grid-cols-2">
                    {section.videos.map((video, index) => {
                      const isExpanded = expandedGalleryVideoIds.has(video.id);
                      const youtubeThumbnailUrl =
                        video.kind === "youtube" && video.videoId
                          ? `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`
                          : null;
                      return (
                      <article
                        key={video.id}
                        className="overflow-hidden rounded-[28px] border border-slate-200 bg-slate-50 shadow-sm"
                      >
                        <div className="aspect-video bg-slate-950">
                          {video.kind === "youtube" && video.videoId ? (
                            isExpanded ? (
                              <iframe
                                src={`https://www.youtube.com/embed/${video.videoId}?rel=0&autoplay=1`}
                                title={video.title || `Tournament video ${index + 1}`}
                                className="h-full w-full"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowFullScreen
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedGalleryVideoIds((current) => {
                                    const next = new Set(current);
                                    next.add(video.id);
                                    return next;
                                  })
                                }
                                className="group relative block h-full w-full overflow-hidden text-left"
                                aria-label={video.title || `Play tournament video ${index + 1}`}
                              >
                                {youtubeThumbnailUrl ? (
                                  <img
                                    src={youtubeThumbnailUrl}
                                    alt={video.title || `Tournament video ${index + 1}`}
                                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                                    loading="lazy"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <div className="flex h-full items-center justify-center text-sm font-semibold text-slate-400">
                                    Video preview unavailable
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-slate-950/20" />
                                <div className="absolute inset-0 flex items-center justify-center">
                                  <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-white/92 text-slate-950 shadow-[0_18px_40px_rgba(15,23,42,0.25)] transition group-hover:scale-105">
                                    <span className="ml-1 text-2xl">Play</span>
                                  </span>
                                </div>
                                <div className="absolute bottom-4 left-4 rounded-full bg-slate-950/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
                                  Load video
                                </div>
                              </button>
                            )
                          ) : video.kind === "soop" && video.soopUrl ? (
                            <iframe
                              src={video.soopUrl}
                              title={video.title || `SOOP video ${index + 1}`}
                              className="h-full w-full"
                              allow="autoplay; fullscreen; picture-in-picture"
                              allowFullScreen
                            />
                          ) : video.fileUrl ? (
                            <video
                              src={video.fileUrl}
                              controls
                              playsInline
                              preload="metadata"
                              className="h-full w-full"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center text-sm font-semibold text-slate-400">
                              Video unavailable
                            </div>
                          )}
                        </div>
                          <div className="space-y-2 px-5 py-4">
                            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                              {video.kind === "youtube"
                                ? `YouTube video ${index + 1}`
                                : video.kind === "soop"
                                  ? `SOOP video ${index + 1}`
                                : formatGalleryCapturedAt(video.createdAt) || "Uploaded video"}
                            </div>
                          <div className="text-base font-bold text-slate-950">
                            {video.title || "Tournament video"}
                          </div>
                          {video.kind === "youtube" && video.youtubeUrl ? (
                            <a
                              href={video.youtubeUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex text-sm font-semibold text-emerald-700 transition hover:text-emerald-800"
                            >
                              Open on YouTube
                            </a>
                          ) : video.kind === "soop" && video.soopUrl ? (
                            <a
                              href={video.soopUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex text-sm font-semibold text-emerald-700 transition hover:text-emerald-800"
                            >
                              Open on SOOP
                            </a>
                          ) : video.kind === "upload" && video.fileUrl ? (
                            <a
                              href={video.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex text-sm font-semibold text-emerald-700 transition hover:text-emerald-800"
                            >
                              Open video file
                            </a>
                          ) : null}
                        </div>
                      </article>
                    )})}
                  </div>
                ) : null}

                {section.images.length > 0 ? (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {section.images.map((image, index) => {
                      const lightboxIndex = flatGalleryImages.findIndex(
                        (entry) =>
                          entry.id === image.id &&
                          entry.mediaId === image.mediaId &&
                          entry.sectionTitle === section.title,
                      );

                      return (
                        <button
                          key={`${section.key}-${image.id}-${index}`}
                          type="button"
                          onClick={() =>
                            setSelectedGalleryImageIndex(
                              lightboxIndex >= 0 ? lightboxIndex : null,
                            )
                          }
                          className="group overflow-hidden rounded-[28px] border border-slate-200 bg-slate-50 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-[0_20px_60px_rgba(15,23,42,0.12)]"
                        >
                          <div className="aspect-[4/3] overflow-hidden bg-slate-200">
                            {image.previewUrl ? (
                              <img
                                src={image.previewUrl}
                                alt={image.alt || image.name}
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center text-sm font-semibold text-slate-400">
                                No preview
                              </div>
                            )}
                          </div>
                          <div className="space-y-2 px-5 py-4">
                            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                              Photo {index + 1}
                            </div>
                            <div className="line-clamp-2 text-base font-bold text-slate-950">
                              {image.caption || image.alt || image.name}
                            </div>
                            {image.capturedAt ? (
                              <div className="text-xs font-medium text-slate-500">
                                {formatGalleryCapturedAt(image.capturedAt) || image.capturedAt}
                              </div>
                            ) : null}
                            <div className="text-sm font-semibold text-emerald-700 transition group-hover:text-emerald-800">
                              View fullscreen
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
        {selectedGalleryImage ? (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/92 p-4 backdrop-blur-sm"
            onClick={() => setSelectedGalleryImageIndex(null)}
          >
            <div
              className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[28px] border border-white/10 bg-slate-950 shadow-[0_30px_120px_rgba(2,6,23,0.75)]"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4 text-white">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">
                    {selectedGalleryImage.sectionTitle}
                  </div>
                  <div className="mt-1 truncate text-base font-bold sm:text-lg">
                    {selectedGalleryImage.caption ||
                      selectedGalleryImage.alt ||
                      selectedGalleryImage.name}
                  </div>
                  {selectedGalleryImage.capturedAt ? (
                    <div className="mt-1 text-xs font-medium text-white/55">
                      {formatGalleryCapturedAt(selectedGalleryImage.capturedAt) ||
                        selectedGalleryImage.capturedAt}
                    </div>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  {buildGalleryDownloadHref(
                    selectedGalleryImage.originalUrl,
                    selectedGalleryImage.name,
                  ) ? (
                    <a
                      href={
                        buildGalleryDownloadHref(
                          selectedGalleryImage.originalUrl,
                          selectedGalleryImage.name,
                        ) as string
                      }
                      className="inline-flex h-11 items-center rounded-full border border-white/15 bg-white/5 px-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-white/10"
                    >
                      Download
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setSelectedGalleryImageIndex(null)}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/5 text-xl font-semibold text-white transition hover:bg-white/10"
                    aria-label="Close fullscreen image"
                  >
                    X
                  </button>
                </div>
              </div>
              <div className="relative flex min-h-[60vh] items-center justify-center bg-black">
                {flatGalleryImages.length > 1 ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedGalleryImageIndex((current) => {
                          if (current === null) return current;
                          return current === 0
                            ? flatGalleryImages.length - 1
                            : current - 1;
                        })
                      }
                      className="absolute left-4 top-1/2 z-10 inline-flex h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-slate-950/90 text-3xl font-black text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] ring-1 ring-black/30 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-white/80 sm:left-6"
                      aria-label="Previous image"
                    >
                      &lt;
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedGalleryImageIndex((current) => {
                          if (current === null) return current;
                          return current === flatGalleryImages.length - 1
                            ? 0
                            : current + 1;
                        })
                      }
                      className="absolute right-4 top-1/2 z-10 inline-flex h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-slate-950/90 text-3xl font-black text-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] ring-1 ring-black/30 transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-white/80 sm:right-6"
                      aria-label="Next image"
                    >
                      &gt;
                    </button>
                  </>
                ) : null}
                {selectedGalleryImage.originalUrl ? (
                  <img
                    src={selectedGalleryImage.originalUrl}
                    alt={
                      selectedGalleryImage.alt ||
                      selectedGalleryImage.caption ||
                      selectedGalleryImage.name
                    }
                    className="max-h-[78vh] w-auto max-w-full object-contain"
                  />
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
        </>
      ) : tournamentPanelMode === "timetable" ? (
        <section className="rounded-[32px] border border-slate-200 bg-white p-3 shadow-[0_22px_80px_rgba(15,23,42,0.08)] sm:p-8">
          <div className="flex flex-col gap-4">
            <div>
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                Time table
              </div>
              <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                Tournament schedule
              </h2>
            </div>
            {timetableViewMode === "matches" && timetablePhaseTabs.length > 1 ? (
              <div className="-mx-1 overflow-x-auto pb-1">
                <div className="flex min-w-max gap-2 px-1">
                  {timetablePhaseTabs.map((tab) => {
                    const isActive = tab.key === activeTimetablePhaseKey;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTimetablePhaseKey(tab.key)}
                        className={
                          isActive
                            ? "inline-flex min-h-11 items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white shadow-sm"
                            : "inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                        }
                      >
                        <span>{tab.label}</span>
                        <span
                          className={
                            isActive
                              ? "rounded-full bg-white/15 px-2 py-0.5 text-xs text-white"
                              : "rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500"
                          }
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
            <div className="grid grid-cols-[minmax(0,1fr)_30%] gap-3 md:grid-cols-[minmax(0,1fr)_12rem]">
              <input
                type="search"
                value={timetableSearchQuery}
                onChange={(e) => setTimetableSearchQuery(e.target.value)}
                placeholder={
                  timetableViewMode === "training"
                    ? "Search training slots..."
                    : "Search player, group (e.g. g1), match or date (12/11, 12/11-14/11)..."
                }
                className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-slate-400 focus:bg-white"
              />
              <select
                value={timezoneSelectValue}
                onChange={(e) => handleTimezoneChange(e.target.value)}
                className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-slate-400 focus:bg-white"
              >
                {timezoneOptions.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="w-fit rounded-full border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setTimetableViewMode("matches")}
                className={
                  timetableViewMode === "matches"
                    ? "inline-flex items-center rounded-full bg-slate-950 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white"
                    : "inline-flex items-center rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600 transition hover:text-slate-950"
                }
              >
                Matches
              </button>
              <button
                type="button"
                onClick={() => setTimetableViewMode("training")}
                className={
                  timetableViewMode === "training"
                    ? "inline-flex items-center rounded-full bg-slate-950 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white"
                    : "inline-flex items-center rounded-full px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600 transition hover:text-slate-950"
                }
              >
                Training
              </button>
            </div>
            {!hasLoadedFullEventData && (isEventDataLoading || !eventDataLoadFailed) ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-6 text-sm text-slate-600">
                <div className="flex items-center gap-3">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
                  <span>Loading tournament schedule...</span>
                </div>
              </div>
            ) : eventDataLoadFailed && !hasLoadedFullEventData ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-800">
                The tournament schedule could not be loaded. Please try again.
              </div>
            ) : visibleTimetableSlots.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-6 text-sm text-slate-600">
                {timetableViewMode === "training"
                  ? "No training slots have been published yet."
                  : "No timetable has been published yet."}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-sm">
                    <thead className="bg-slate-900 text-white">
                      <tr>
                        <th className="px-4 py-3 text-center font-semibold">Date</th>
                        <th className="px-4 py-3 text-center font-semibold">Time</th>
                        <th className="px-4 py-3 text-center font-semibold">Table</th>
                        <th className="px-6 py-3 text-center font-semibold">Players</th>
                        {timetableViewMode === "matches" ? (
                          <>
                            <th className="px-4 py-3 text-center font-semibold">Group</th>
                            <th className="px-4 py-3 text-center font-semibold">Number</th>
                            <th className="px-4 py-3 text-center font-semibold">Stage</th>
                          </>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleTimetableSlots.map((slot) => {
                        const shiftedDateTime =
                          formatDeclaredWallClockInViewerZone(
                            slot.date,
                            slot.time,
                            venueTimezoneName ?? eventTimezoneName,
                            effectiveTimezoneOffset ?? 180,
                            effectiveTimezoneName,
                          ) ??
                          declaredWallClock(slot.date, slot.time) ??
                          formatDateTimeWithOffset(
                            slot.dateTime,
                            effectiveTimezoneOffset ?? 180,
                            effectiveTimezoneName,
                          );
                        const dateLabel = shiftedDateTime?.date || slot.date || "-";
                        const timeLabel = shiftedDateTime?.time || slot.time || "-";
                        const placeholderLabel =
                          typeof slot.metadata?.placeholderLabel === "string"
                            ? slot.metadata.placeholderLabel
                            : null;
                        const trainingPlayerFlag =
                          slot.trainingPlayerCountry
                            ? getCountryFlagCdnUrl(slot.trainingPlayerCountry, 40)
                            : null;
                        const resolved =
                          slot.metadata?.resolved === false ? false : true;
                        const leftPlaceholderLabel = buildPlaceholderSideLabel(
                          slot.metadata ?? null,
                          "left",
                          timetableMatchNodeLabelByNumber,
                        );
                        const rightPlaceholderLabel = buildPlaceholderSideLabel(
                          slot.metadata ?? null,
                          "right",
                          timetableMatchNodeLabelByNumber,
                        );
                        const isFinalPlaceholderRow =
                          slot.matchNumber === 57 &&
                          !slot.matchPlayer1Name &&
                          !slot.matchPlayer2Name;
                        const leftLabel = isFinalPlaceholderRow
                          ? null
                          : slot.matchPlayer1Name ||
                            leftPlaceholderLabel ||
                            null;
                        const rightLabel = isFinalPlaceholderRow
                          ? null
                          : slot.matchPlayer2Name ||
                            rightPlaceholderLabel ||
                            null;
                        const hasResolvedPlayers = Boolean(
                          slot.matchPlayer1Name || slot.matchPlayer2Name,
                        );
                        const hasPlayerGrid =
                          !isFinalPlaceholderRow &&
                          (hasResolvedPlayers ||
                            Boolean(leftLabel || rightLabel));
                        const leftResolved = Boolean(slot.matchPlayer1Name);
                        const rightResolved = Boolean(slot.matchPlayer2Name);
                        const matchPlayer1Flag = leftResolved
                          ? getCountryFlagCdnUrl(slot.matchPlayer1Country ?? null, 40)
                          : null;
                        const matchPlayer2Flag = rightResolved
                          ? getCountryFlagCdnUrl(slot.matchPlayer2Country ?? null, 40)
                          : null;
                        const publicMatchLabel =
                          isFinalPlaceholderRow
                            ? "FINAL"
                            :
                          resolved && slot.matchLabel
                            ? slot.matchLabel
                            : placeholderLabel ||
                              slot.matchLabel ||
                              (slot.slotType !== "match"
                                ? slot.title || slot.subtitle || null
                                : null);
                        return (
                          <tr
                            key={slot.documentId}
                            className="border-t border-slate-200 bg-white text-slate-700"
                          >
                            <td className="px-4 py-3 whitespace-nowrap text-center align-middle">{dateLabel}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-center align-middle">{timeLabel}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-center align-middle">{slot.tableLabel || "-"}</td>
                            <td className="px-6 py-3 align-middle">
                              <div className="flex flex-col items-center gap-1 text-center">
                                {slot.slotType === "training" && slot.trainingPlayerName ? (
                                  <span className="grid grid-cols-[20px_minmax(0,max-content)] items-center justify-center gap-2 font-semibold text-slate-950">
                                    <span className="flex h-4 w-5 items-center justify-center">
                                      {trainingPlayerFlag ? (
                                        <img
                                          src={trainingPlayerFlag}
                                          alt={slot.trainingPlayerCountry || "flag"}
                                          className="h-3.5 w-5 rounded-[2px] object-cover"
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                        />
                                      ) : null}
                                    </span>
                                    <span className="text-center">{highlightText(slot.trainingPlayerName, timetableTextQuery)}</span>
                                  </span>
                                ) : hasPlayerGrid ? (
                                  <div className="grid w-full min-w-[28rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
                                    <span className={`flex items-center justify-end gap-2 text-right ${leftResolved ? "font-semibold text-slate-950" : "font-medium text-slate-500"}`}>
                                      <span>{highlightText(leftLabel || "", timetableTextQuery)}</span>
                                      {matchPlayer1Flag ? (
                                        <img
                                          src={matchPlayer1Flag}
                                          alt={slot.matchPlayer1Country || "flag"}
                                          className="h-3.5 w-5 rounded-[2px] object-cover"
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                        />
                                      ) : null}
                                    </span>
                                    <span className={`text-center font-semibold uppercase tracking-[0.16em] ${leftResolved && rightResolved ? "text-slate-500" : "text-slate-400"}`}>
                                      VS
                                    </span>
                                    <span className={`flex items-center justify-start gap-2 text-left ${rightResolved ? "font-semibold text-slate-950" : "font-medium text-slate-500"}`}>
                                      {matchPlayer2Flag ? (
                                        <img
                                          src={matchPlayer2Flag}
                                          alt={slot.matchPlayer2Country || "flag"}
                                          className="h-3.5 w-5 rounded-[2px] object-cover"
                                          loading="lazy"
                                          referrerPolicy="no-referrer"
                                        />
                                      ) : null}
                                      <span>{highlightText(rightLabel || "", timetableTextQuery)}</span>
                                    </span>
                                  </div>
                                ) : publicMatchLabel ? (
                                  <span className="w-full text-center font-medium text-slate-500">
                                    {highlightText(
                                      publicMatchLabel,
                                      timetableTextQuery,
                                    )}
                                  </span>
                                ) : null}
                                {slot.description && slot.slotType !== "training" ? (
                                  <span className="text-xs text-slate-500">
                                    {highlightText(
                                      toPlainText(slot.description),
                                      timetableTextQuery,
                                    )}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            {timetableViewMode === "matches" ? (
                              <>
                                <td className="px-4 py-3 whitespace-nowrap text-center align-middle">
                                  {slot.matchRound === "placement" && slot.matchGroupLabel
                                    ? slot.matchGroupLabel
                                    : slot.groupNumber !== null
                                      ? formatGroupDisplayLabel(
                                          slot.groupNumber,
                                          stageLabelModeByDocumentId.get(
                                            slot.stageDocumentId ?? "",
                                          ) ?? "letters",
                                        )
                                      : "-"}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-center align-middle">
                                  {slot.matchNumber !== null ? `Match ${slot.matchNumber}` : "-"}
                                </td>
                                <td className="px-4 py-3 text-center align-middle">{slot.stageTitle || slot.customStageLabel || "-"}</td>
                              </>
                            ) : null}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : tournamentPanelMode === "news" ? (
        /* Η καρτέλα News αποδίδεται έξω από το `mainContent` (βλ. `newsPanel` παρακάτω):
           έτσι μένει στο HTML και όταν η καρτέλα είναι κλειστή, ώστε ο crawler να
           βλέπει τους συνδέσμους προς τα άρθρα. Εδώ σταματά η αλυσίδα για να μη
           ζωγραφιστεί από κάτω το TournamentEventsContent. */
        null
      ) : (
        <TournamentEventsContent
            key={`${summary.documentId}:${selectedStageDocumentId ?? "default"}:${overviewMode === "ranks" ? koRankingRound : "matches"}`}
            eventIdOverride={summary.documentId}
            initialEventData={initialEventData}
            eventDataOverride={eventData}
            nestedInPage
            disableAutoRefresh
            preferNativeNames={isNationalFederationLevel(summary.federationLevel)}
            preferredStageDocumentId={selectedStageDocumentId}
            preferredGroupParam={effectiveGroupParam}
            preferredMatchParam={effectiveMatchParam}
            timezoneOffsetMinutes={effectiveTimezoneOffset ?? 180}
            timezoneName={effectiveTimezoneName}
            venueTimezoneName={venueTimezoneName ?? eventTimezoneName}
            timezoneOptions={timezoneOptions}
            onTimezoneChange={handleTimezoneChange}
            onStageSelect={(stageDocumentId) => {
              setTournamentPanelMode("stages");
              setSelectedStageDocumentId(stageDocumentId);
            }}
            showPublishedFinalResults={tournamentPanelMode === "finals"}
            showTimetable={false}
            stageViewMode={overviewMode}
            koRankingRound={koRankingRound}
            onKoRankingRoundChange={handleKoRankingRoundChange}
            embeddedOverride={embedded}
            showStandaloneTitle={false}
            showEventHeader={false}
            emptyStateMessage="This tournament page is missing event data."
            liveSessionsOverride={presentedEventLiveSessions}
            bracketBranding={bracketBranding}
            onLiveMatchOpen={(sessionId) => {
              setHighlightedLiveSessionId(sessionId);
              switchToLive();
            }}
          />
      )
    ) : (
      <section ref={liveContentRef} className="space-y-6">
        {/* Δοκιμή: το πάνελ (φύλλο αγώνα) κάτω από τις κάρτες, όχι δεξιά. */}
        <div className="flex flex-col gap-6" style={videoDrawerShellStyle}>
          <div className="min-w-0 flex-1">
            {externalLiveTableSessions.length > 0 ? (
              <section className="mb-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-700">
                      {summary.externalLiveSource === "kozoom" ? "Kozoom live" : "Five&Six live"}
                    </div>
                    <h2 className="mt-1 text-xl font-black tracking-normal text-slate-950">
                      Live tables
                    </h2>
                  </div>
                  {externalLiveTablesUpdatedAt ? (
                    <div className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-500">
                      Updated{" "}
                      {new Date(externalLiveTablesUpdatedAt).toLocaleTimeString("el-GR", {
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      })}
                    </div>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  {externalLiveTableSessions.map((session) => {
                    const state = session.state ?? {};
                    const tableLabel = state.tableName ? `Table ${state.tableName}` : session.screenId;
                    return (
                      <div key={session.sessionId} className="relative">
                        {tableLabel ? (
                          <div className="mb-2 flex items-center gap-3 px-1">
                            <div className="inline-flex rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-black uppercase tracking-[0.18em] text-slate-700 shadow-sm">
                              {tableLabel}
                            </div>
                          </div>
                        ) : null}
                        <LiveScoreBoardCard
                          sessionId={session.sessionId}
                          inlineExpandable
                          expanded={expandedLiveSessionIds.has(session.sessionId)}
                          onExpandedChange={handleInlineCardExpandedChange}
                          clubName={session.clubName}
                          updatedAt={session.updatedAt}
                          timerRunning={state.isRunning}
                          inningsCount={state.inningsCount}
                          player1={{
                            name: state.playerAName || "Player A",
                            country: state.playerACountry ?? null,
                            photoUrl: state.playerAPhotoUrl ?? null,
                            photoMainUrl: state.playerAPhotoMainUrl ?? null,
                            points: state.scoreA ?? 0,
                            run: state.runA ?? 0,
                            liveRun: state.liveRunA ?? 0,
                            innings: state.inningsA ?? state.inningsCount ?? 0,
                            hr: state.bestRunA ?? 0,
                            avgFormatted: state.avgFormattedA,
                            targetPoints: state.targetPointsA ?? null,
                          }}
                          player2={{
                            name: state.playerBName || "Player B",
                            country: state.playerBCountry ?? null,
                            photoUrl: state.playerBPhotoUrl ?? null,
                            photoMainUrl: state.playerBPhotoMainUrl ?? null,
                            points: state.scoreB ?? 0,
                            run: state.runB ?? 0,
                            liveRun: state.liveRunB ?? 0,
                            innings: state.inningsB ?? state.inningsCount ?? 0,
                            hr: state.bestRunB ?? 0,
                            avgFormatted: state.avgFormattedB,
                            targetPoints: state.targetPointsB ?? null,
                          }}
                          current={state.current}
                          onNavigate={() => undefined}
                          hasLiveVideos={false}
                        />
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : null}
        {isLiveLoading && liveCards.length === 0 && externalLiveTableSessions.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-2 sm:p-6 text-sm text-slate-500 shadow-[0_16px_60px_rgba(15,23,42,0.08)]">
            Loading live scores...
          </div>
        ) : liveError && liveCards.length === 0 && externalLiveTableSessions.length === 0 ? (
          <div className="rounded-3xl border border-red-200 bg-red-50 px-5 py-6 text-sm text-red-700 shadow-[0_16px_60px_rgba(15,23,42,0.08)]">
            {liveError}
          </div>
        ) : liveCards.length === 0 && externalLiveTableSessions.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-2 sm:p-6 text-center text-slate-600 shadow-[0_16px_60px_rgba(15,23,42,0.08)]">
            Waiting for live scores...
          </div>
        ) : liveCards.length > 0 ? (
          /* Μία κάρτα ανά σειρά σε κινητό (και σε οριζόντια οθόνη)· δύο στήλες από lg. */
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {liveCards.map((session) => {
              const state = (session.state ?? {}) as any;
              const tableLabel = resolveLiveSessionTableLabel(session, timetableSlots);
              const photoFallback =
                apiPhotoFallbackBySessionId.get(
                  String(
                    session.sessionId ||
                      session.documentId ||
                      session.screenIdentifier ||
                      session.screenId ||
                      session.id ||
                      "",
                  ).trim(),
                ) ?? null;
              const boardInteractionDisabled = Boolean(
                highlightItem || suppressLiveGridClicks,
              );
              return (
                <div
                  key={session.sessionId}
                  id={`tournament-live-session-${session.sessionId}`}
                  className={
                    highlightedLiveSessionId === session.sessionId
                      ? "relative rounded-[30px]"
                      : "relative"
                  }
                >
                  {!highlightItem &&
                  groupPopoverBySessionId.has(session.sessionId) &&
                  openGroupSessionId === session.sessionId ? (
                    <GroupTooltip
                      data={groupPopoverBySessionId.get(session.sessionId)!}
                      embedded={embedded}
                      locale={browserLocale ?? undefined}
                      tournamentContextSlug={tournamentContextSlug}
                    />
                  ) : null}
                  {tableLabel ? (
                    <div className="mb-2 flex items-center gap-3 px-1">
                      <div className="inline-flex rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-black uppercase tracking-[0.18em] text-slate-700 shadow-sm">
                        {tableLabel}
                      </div>
                    </div>
                  ) : null}
                  <div
                    className={
                      boardInteractionDisabled ? "pointer-events-none" : ""
                    }
                  >
                    <LiveScoreBoardCard
                      sessionId={session.sessionId}
                      inlineExpandable
                      expanded={expandedLiveSessionIds.has(session.sessionId)}
                      onExpandedChange={handleInlineCardExpandedChange}
                      clubName={session.clubName}
                      clubCity={session.clubCity}
                      updatedAt={session.updatedAt}
                      timerProgress={state.progress}
                      timerTotal={state.totalBlocks}
                      timerRunning={state.isRunning}
                      timeoutsUsed1={state.timeoutsA}
                      maxTimeouts1={state.maxTimeoutsA}
                      timeoutsUsed2={state.timeoutsB}
                      maxTimeouts2={state.maxTimeoutsB}
                      showTimeouts={
                        Number(
                          state.maxTimeoutsA ?? state.maxTimeoutsB ?? 0,
                        ) > 0
                      }
                      inningsCount={state.inningsCount}
                      gameDurationSeconds={state.gameDurationSeconds}
                      player1={{
                        name: state.playerAName || "Player A",
                        country: state.playerACountry ?? null,
                        photoUrl: resolveSessionMatchedPhotoValue(
                          state.playerAPhotoUrl,
                          photoFallback?.playerAPhotoUrl,
                          state.playerAName,
                          photoFallback?.playerAName,
                        ),
                        photoMainUrl: resolveSessionMatchedPhotoValue(
                          state.playerAPhotoMainUrl,
                          photoFallback?.playerAPhotoMainUrl,
                          state.playerAName,
                          photoFallback?.playerAName,
                        ),
                        points: state.scoreA ?? 0,
                        run: state.runA ?? 0,
                        liveRun: state.liveRunA ?? 0,
                        innings: state.inningsA ?? 0,
                        hr: state.bestRunA ?? 0,
                        flag: "GR",
                        avgFormatted: state.avgFormattedA,
                        accPercent: state.accPercentA,
                        secondsPerInning: state.secondsPerInningA,
                        playerTimeSeconds: state.playerATimeSeconds,
                        targetPoints: state.targetPointsA ?? null,
                      }}
                      player2={{
                        name: state.playerBName || "Player B",
                        country: state.playerBCountry ?? null,
                        photoUrl: resolveSessionMatchedPhotoValue(
                          state.playerBPhotoUrl,
                          photoFallback?.playerBPhotoUrl,
                          state.playerBName,
                          photoFallback?.playerBName,
                        ),
                        photoMainUrl: resolveSessionMatchedPhotoValue(
                          state.playerBPhotoMainUrl,
                          photoFallback?.playerBPhotoMainUrl,
                          state.playerBName,
                          photoFallback?.playerBName,
                        ),
                        points: state.scoreB ?? 0,
                        run: state.runB ?? 0,
                        liveRun: state.liveRunB ?? 0,
                        innings: state.inningsB ?? 0,
                        hr: state.bestRunB ?? 0,
                        flag: "GR",
                        avgFormatted: state.avgFormattedB,
                        accPercent: state.accPercentB,
                        secondsPerInning: state.secondsPerInningB,
                        playerTimeSeconds: state.playerBTimeSeconds,
                        targetPoints: state.targetPointsB ?? null,
                      }}
                      current={state.current}
                      onNavigate={() => handleCardClick(session)}
                      hasLiveVideos={
                        normalizeLiveVideoEntries(
                          session.liveVideos ?? state.liveVideos,
                        ).length > 0
                      }
                      liveVideosSelected={
                        videoDrawerSelectedSessionIds.includes(session.sessionId) ||
                        (!isWideDesktop && mobileVideoDrawerSessionId === session.sessionId)
                      }
                      compactExpandedLayout={false}
                      onOpenLiveVideos={(_sessionId, origin) =>
                        handleOpenLiveVideos(session, origin)
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
          </div>
          {videoDrawerOpen && isWideDesktop ? (
            <div className="w-full shrink-0">
              <LiveVideoDrawer
                open={videoDrawerOpen}
                sessions={tournamentVideoSessions}
                initialSessionId={videoDrawerSessionId}
                initialVideoId={videoDrawerVideoId}
                launchOrigin={videoDrawerLaunchOrigin}
                heading={summary.title || "Tournament live videos"}
                onSelectedSessionsChange={setVideoDrawerSelectedSessionIds}
                onClose={() => undefined}
              />
            </div>
          ) : null}
        </div>
        {mobileVideoDrawerSessionId && !isWideDesktop ? (
          <div ref={mobileVideoDrawerRef} className="mt-6 xl:hidden">
            <LiveVideoDrawer
              open
              sessions={tournamentVideoSessions}
              initialSessionId={mobileVideoDrawerSessionId}
              initialVideoId={mobileVideoDrawerVideoId}
              launchOrigin={videoDrawerLaunchOrigin}
              heading={summary.title || "Tournament live videos"}
              onSelectedSessionsChange={setVideoDrawerSelectedSessionIds}
              onClose={() => undefined}
            />
          </div>
        ) : null}
        <LiveStatsHighlightModal
          item={highlightItem}
          onClose={handleHighlightClose}
        />
      </section>
    );

  // Στο κινητό η σειρά εικονιδίων (Live / Tournament / …) πάει ΚΑΤΩ από την
  // κάρτα πληροφοριών· από `lg` και πάνω μένει μέσα στην πρώτη στήλη όπως πριν.
  /* Αφίσα hero: πεδίο `hero_image` του event (Admin → Tournament → Events →
     Hero Poster). Χωρίς hardcoded χάρτη — κάθε διοργάνωση τη ρυθμίζει μόνη της. */
  const heroPosterUrl = normalizeMediaUrl(eventData?.data?.hero_image) ?? null;
  const heroPosterOpacityValue = Number(
    eventData?.data?.hero_image_opacity ?? 47,
  );
  const heroPosterOpacity = Number.isFinite(heroPosterOpacityValue)
    ? Math.min(100, Math.max(5, heroPosterOpacityValue))
    : 47;
  const heroPosterZoomValue = Number(eventData?.data?.hero_image_zoom ?? 100);
  const heroPosterZoom = Number.isFinite(heroPosterZoomValue)
    ? Math.min(400, Math.max(25, heroPosterZoomValue))
    : 100;
  const heroPosterFocalXValue = Number(
    eventData?.data?.hero_image_focal_x ?? 50,
  );
  const heroPosterFocalX = Number.isFinite(heroPosterFocalXValue)
    ? Math.min(100, Math.max(0, heroPosterFocalXValue))
    : 50;
  const heroPosterFocalYValue = Number(
    eventData?.data?.hero_image_focal_y ?? 50,
  );
  const heroPosterFocalY = Number.isFinite(heroPosterFocalYValue)
    ? Math.min(100, Math.max(0, heroPosterFocalYValue))
    : 50;

  /* Χορηγοί: πεδίο `footer_sponsors` του event (Admin → Tournament → Events →
     Sponsors). Λωρίδα λογοτύπων πριν το «Data & methodology». */
  /* Sponsor links: `footer_sponsors_links` = [{ id, url }]. Matched by media id,
     documentId or — as a fallback — by the logo url. */
  const footerSponsorLinks = (() => {
    const map = new Map<string, string>();
    const rawLinks = eventData?.data?.footer_sponsors_links;
    const entries = Array.isArray(rawLinks) ? rawLinks : [];
    entries.forEach((entry) => {
      if (!entry || typeof entry !== "object") return;
      const record = entry as Record<string, unknown>;
      const target = typeof record.url === "string" ? record.url.trim() : "";
      if (!target) return;
      const idValue = record.id;
      if (typeof idValue === "number" && Number.isFinite(idValue)) {
        map.set(`id:${idValue}`, target);
      } else if (typeof idValue === "string" && idValue.trim()) {
        const trimmed = idValue.trim();
        if (/^\d+$/.test(trimmed)) map.set(`id:${Number(trimmed)}`, target);
        map.set(`doc:${trimmed}`, target);
      }
    });
    return map;
  })();

  const footerSponsors = (() => {
    const raw = eventData?.data?.footer_sponsors;
    const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const seen = new Set<string>();
    const logos: Array<{ key: string; url: string; alt: string; link: string | null }> = [];
    entries.forEach((entry, index) => {
      const url = normalizeMediaUrl(entry);
      if (!url || seen.has(url)) return;
      seen.add(url);
      const node =
        entry && typeof entry === "object"
          ? (entry as Record<string, unknown>)
          : {};
      const attributes =
        node.attributes && typeof node.attributes === "object"
          ? (node.attributes as Record<string, unknown>)
          : node;
      const altText =
        typeof attributes.alternativeText === "string"
          ? attributes.alternativeText.trim()
          : "";
      const name =
        typeof attributes.name === "string" ? attributes.name.trim() : "";
      const rawId = node.id ?? attributes.id;
      const mediaId =
        typeof rawId === "number"
          ? rawId
          : typeof rawId === "string" && /^\d+$/.test(rawId.trim())
            ? Number(rawId.trim())
            : null;
      const documentId =
        typeof attributes.documentId === "string"
          ? attributes.documentId.trim()
          : typeof node.documentId === "string"
            ? node.documentId.trim()
            : "";
      const link =
        (mediaId !== null ? footerSponsorLinks.get(`id:${mediaId}`) : undefined) ??
        (documentId ? footerSponsorLinks.get(`doc:${documentId}`) : undefined) ??
        null;
      logos.push({ key: `${url}-${index}`, url, alt: altText || name, link });
    });
    return logos;
  })();

  const heroMenuRow = (
    <div className="relative flex w-full max-w-full flex-nowrap items-center gap-2 lg:w-fit">
      {/* Κεντραρισμένο ως προς τα εικονίδια, ακριβώς από κάτω τους. */}
      <HeroMenuHelpStrip placement="row" />
      <HeroMenuButton
        label="Live"
        iconSrc="/icons%20webp/live3.webp"
        active={activeView === "live"}
        onClick={switchToLive}
        href={externalLiveTablesHref}
      />
      <HeroMenuButton
        label={labels.tournament}
        iconSrc="/icons%20webp/Tournament1.webp"
        active={activeView === "tournament" && tournamentPanelMode === "stages"}
        onClick={switchToTournament}
        href={panelBasePath}
        hrefMode="state"
      />
      <HeroMenuButton
        label={labels.timetable}
        iconSrc="/icons%20webp/schedule1.webp"
        active={activeView === "tournament" && tournamentPanelMode === "timetable"}
        onClick={() => {
          setTournamentPanelMode("timetable");
          setActiveView("tournament");
        }}
        href={panelBasePath ? `${panelBasePath}/timetable` : null}
        hrefMode="state"
      />
      <HeroMenuButton
        label={labels.standings}
        iconSrc="/icons%20webp/finalrank1.webp"
        active={activeView === "tournament" && tournamentPanelMode === "finals"}
        onClick={openFinalStandings}
        href={panelBasePath ? `${panelBasePath}/standings` : null}
        hrefMode="state"
      />
      <HeroMenuButton
        label={labels.gallery}
        iconSrc="/icons%20webp/photo%20gallery1.webp"
        active={activeView === "tournament" && tournamentPanelMode === "gallery"}
        onClick={() => {
          setTournamentPanelMode("gallery");
          setActiveView("tournament");
        }}
        href={panelBasePath ? `${panelBasePath}/gallery` : null}
        hrefMode="state"
      />
      {relatedNewsCount > 0 ? (
        /* Άρθρα για τη διοργάνωση: emoji αντί εικονιδίου (δεν υπάρχει news icon στο
           /icons webp) — ίδιο μέγεθος/πλαίσιο με τα υπόλοιπα κουμπιά του hero.
           Ανοίγει ΚΑΡΤΕΛΑ (όπως τα υπόλοιπα), όχι anchor — η λίστα δεν ζει πια κάτω
           από κάθε καρτέλα. */
        <HeroMenuButton
          label="News"
          emoji="📰"
          active={activeView === "tournament" && tournamentPanelMode === "news"}
          onClick={() => {
            setTournamentPanelMode("news");
            setActiveView("tournament");
          }}
        />
      ) : null}
      <HeroMenuButton
        label={labels.participants}
        iconSrc="/icons%20webp/participants1.webp"
        active={activeView === "tournament" && tournamentPanelMode === "participants"}
        onClick={() => {
          setTournamentPanelMode("participants");
          setActiveView("tournament");
        }}
        href={panelBasePath ? `${panelBasePath}/participants` : null}
        hrefMode="state"
      />
      {hasInfoContent ? (
        <HeroMenuButton
          label={labels.info}
          iconSrc="/icons%20webp/info.webp"
          active={activeView === "tournament" && tournamentPanelMode === "info"}
          onClick={() => {
            setTournamentPanelMode("info");
            setActiveView("tournament");
          }}
          href={panelBasePath ? `${panelBasePath}/info` : null}
        hrefMode="state"
        />
      ) : null}
      {/* Ειδοποιήσεις: ΤΕΛΕΥΤΑΙΟ κουμπί, ώστε η σειρά των υπόλοιπων να μη μετακινηθεί. */}
      <TournamentFollowButton
        eventDocumentId={summary.documentId}
        tournamentTitle={summary.title || "this tournament"}
      />
    </div>
  );


  return (
    <div
      className="mx-auto w-full px-1 py-8 sm:px-6"
      style={{ maxWidth: "var(--bt-page-width, 1280px)" }}
    >
      <HeroMenuHelpProvider>
      <section className="relative overflow-hidden rounded-[32px] border border-black/5 bg-[linear-gradient(135deg,#0f172a_0%,#12263f_45%,#1d4ed8_100%)] text-white shadow-[0_32px_90px_rgba(15,23,42,0.22)]">
        {heroPosterUrl ? (
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div
              className="absolute inset-0 w-full"
              style={{
                backgroundImage: `url(${heroPosterUrl})`,
                backgroundSize: "contain",
                backgroundRepeat: "no-repeat",
                backgroundPosition: `${heroPosterFocalX}% ${heroPosterFocalY}%`,
                transform: `scale(${heroPosterZoom / 100})`,
                transformOrigin: `${heroPosterFocalX}% ${heroPosterFocalY}%`,
                opacity: heroPosterOpacity / 100,
              }}
            />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(15,23,42,0.86)_0%,rgba(15,23,42,0.55)_32%,rgba(15,23,42,0.14)_60%,rgba(15,23,42,0)_100%)]" />
          </div>
        ) : null}
        <div className="relative grid gap-8 px-1 py-8 sm:px-6 lg:grid-cols-[minmax(0,1.62fr)_minmax(290px,0.78fr)] lg:px-10 lg:py-10">
          <div className="min-w-0 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-white/70">
                {resolveTournamentSeasonLabel(summary) ? (
                  <span>Season {resolveTournamentSeasonLabel(summary)}</span>
                ) : null}
                {summary.gameType ? <span>{summary.gameType}</span> : null}
              </div>
              <div className="space-y-3">
                <h1 className="max-w-4xl text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
                  {summary.title}
                </h1>
                {venueMetaParts.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-white/70">
                    {venueMetaParts.map((part, index) => (
                      <span
                        key={`${part}-${index}`}
                        className="inline-flex items-center gap-2"
                      >
                        {index > 0 ? <span className="text-white/55">/</span> : null}
                        <span>{part}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
                <p className="max-w-3xl text-sm leading-7 text-white/75 sm:text-base">
                  Follow every stage, match, and final standing in one polished
                  tournament view built for players, organizers, and fans.
                </p>
              </div>
            </div>
            <div className="hidden w-full overflow-hidden pb-1 lg:block lg:overflow-visible">
              {heroMenuRow}
            </div>
          </div>

          <div className="grid gap-3 rounded-[28px] border border-white/10 bg-white/10 p-2 sm:p-5 backdrop-blur-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-slate-950/25 p-2 sm:p-4">
                <div className="text-[11px] uppercase tracking-[0.18em] text-white/55">
                  Schedule
                </div>
                <div className="mt-2 text-sm font-semibold text-white">
                  {selectedStageScheduleLabel || scheduleLabel || "To be announced"}
                </div>
              </div>
              <div className="flex min-h-[132px] items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-slate-950/25 p-3 sm:min-h-[148px]">
                {organizerLogoUrl ? (
                  summary.organizerHref ? (
                    <Link
                      href={summary.organizerHref}
                      title={organizerName ? `Back to ${organizerName}` : "Back to organiser"}
                      className="flex h-full w-full items-center justify-center rounded-xl transition hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                      {organizerLogo}
                    </Link>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      {organizerLogo}
                    </div>
                  )
                ) : (
                  <div className="text-center">
                    <div className="text-[11px] uppercase tracking-[0.18em] text-white/55">
                      Organizer
                    </div>
                    <div className="mt-2 text-sm font-semibold text-white/80">
                      Logo coming soon
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-950/25 p-2 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-[11px] uppercase tracking-[0.18em] text-white/55">
                  Stage overview
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center rounded-full border border-white/10 bg-slate-950/50 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                    <button
                      type="button"
                      onClick={() => {
                        setOverviewMode("results");
                        setTournamentPanelMode("stages");
                        setActiveView("tournament");
                      }}
                      disabled={tournamentPanelMode === "finals"}
                      className={
                        overviewMode === "results"
                          ? tournamentPanelMode === "finals"
                            ? "rounded-full bg-white/20 inline-flex min-h-11 items-center px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50 transition cursor-not-allowed"
                            : "rounded-full bg-white inline-flex min-h-11 items-center px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-950 transition"
                          : tournamentPanelMode === "finals"
                            ? "rounded-full inline-flex min-h-11 items-center px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40 transition cursor-not-allowed"
                            : "rounded-full inline-flex min-h-11 items-center px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/68 transition hover:text-white"
                      }
                      aria-pressed={overviewMode === "results"}
                    >
                      Matches
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOverviewMode("ranks");
                        setTournamentPanelMode("stages");
                        setActiveView("tournament");
                        if (selectedStage?.documentId) {
                          void refreshStageStandings(
                            selectedStage.documentId,
                            getStageRankingRoundParam(selectedStage, koRankingRound),
                          );
                        }
                      }}
                      disabled={tournamentPanelMode === "finals"}
                      className={
                        overviewMode === "ranks"
                          ? tournamentPanelMode === "finals"
                            ? "rounded-full bg-white/20 inline-flex min-h-11 items-center px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50 transition cursor-not-allowed"
                            : "rounded-full bg-white inline-flex min-h-11 items-center px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-950 transition"
                          : tournamentPanelMode === "finals"
                            ? "rounded-full inline-flex min-h-11 items-center px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40 transition cursor-not-allowed"
                            : "rounded-full inline-flex min-h-11 items-center px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/68 transition hover:text-white"
                      }
                      aria-pressed={overviewMode === "ranks"}
                    >
                      Ranking
                    </button>
                  </div>
                </div>
              </div>
              {tournamentPanelMode === "finals" ? null : stageCount > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {summary.stages.map((stage, index) => {
                    const isSelected = selectedStageDocumentId === stage.documentId;
                    const label =
                      stage.title?.trim() || `Stage ${index + 1}`;

                    return (
                      <button
                        key={stage.documentId || `${label}-${index}`}
                        type="button"
                        onClick={() => {
                          userSelectedStageRef.current = true;
                          clearDeepLinkStageParams();
                          setSelectedStageDocumentId(stage.documentId);
                          setTournamentPanelMode("stages");
                          setActiveView("tournament");
                          if (overviewMode === "ranks") {
                            const eventStage =
                              eventStages.find((entry) => entry.documentId === stage.documentId) ??
                              null;
                            void refreshStageStandings(
                              stage.documentId,
                              getStageRankingRoundParam(eventStage, koRankingRound),
                            );
                          }
                        }}
                        className={
                          isSelected
                            ? "inline-flex items-center rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-950 transition"
                            : "inline-flex min-h-11 items-center rounded-full border border-white/12 bg-white/8 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/72 transition hover:bg-white/15 hover:text-white"
                        }
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              {tournamentPanelMode === "finals" ? null : summary.stages.length === 0 ? (
                <div className="mt-3 text-sm text-white/70">
                  No stages published yet.
                </div>
              ) : null}
            </div>
          </div>
          <div className="w-full overflow-hidden pb-1 lg:hidden">
            {heroMenuRow}
          </div>
        </div>
      </section>
      </HeroMenuHelpProvider>

      <BackButton fallbackHref="/tournaments" className="mt-4" />

      <div ref={tournamentContentRef} className="mt-2">
        {mainContent}
        {/* Γράφημα μέσου όρου ανά φάση: φαίνεται ΜΟΝΟ στην καρτέλα «Final standings»
            (γενική κατάταξη), αλλά μένει στο HTML (κρυμμένο) ώστε να το βλέπει ο
            crawler — ίδια λογική με την καρτέλα News. */}
        {stageChart ? (
          <section
            hidden={tournamentPanelMode !== "finals"}
            className="mt-8"
          >
            {stageChart}
          </section>
        ) : null}
        {/* Καρτέλα News: πάντα στο HTML (κρυμμένη όταν δεν είναι ενεργή) ώστε οι
            σύνδεσμοι προς τα άρθρα να υπάρχουν για τον crawler. */}
        {newsSection ? (
          <section
            hidden={
              !(activeView === "tournament" && tournamentPanelMode === "news")
            }
            className="rounded-[32px] border border-slate-200 bg-white p-3 shadow-[0_22px_80px_rgba(15,23,42,0.08)] sm:p-8"
          >
            <div className="flex flex-col gap-4">
              <div>
                <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                  Tournament news
                </div>
                <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                  Articles about {tournamentTitle}
                </h2>
              </div>
              {newsSection}
            </div>
          </section>
        ) : null}
      </div>
      {footerSponsors.length > 0 ? (
        <section className="mt-6 border-t border-slate-200 pt-6">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            {footerSponsors.map((logo) =>
              logo.link ? (
                <a
                  key={logo.key}
                  href={logo.link}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="inline-flex items-center justify-center"
                >
                  <img
                    src={logo.url}
                    alt={logo.alt}
                    loading="lazy"
                    className="h-9 w-auto max-w-[150px] object-contain opacity-75 transition hover:opacity-100 md:h-11"
                  />
                </a>
              ) : (
                <img
                  key={logo.key}
                  src={logo.url}
                  alt={logo.alt}
                  loading="lazy"
                  className="h-9 w-auto max-w-[150px] object-contain opacity-75 transition hover:opacity-100 md:h-11"
                />
              ),
            )}
          </div>
        </section>
      ) : null}
      {/* Η σημείωση «Data & methodology» ζει ΜΟΝΟ στη δημόσια σελίδα. Μέσα σε
          iframe (σύλλογος/ομοσπονδία) είναι νομικό/μεθοδολογικό κείμενο που
          τραβά την προσοχή από τα σκορ και δεν ζητήθηκε από τον οικοδεσπότη. */}
      {!embedded ? (
        <div className="mt-4">
          <DataMethodologyNote
            source={federationWebsiteCredit({
              slug: summary.organizerFederationSlug,
              website: summary.organizerWebsite,
            })}
            locale={/hellenic/i.test(summary.organizerFederationSlug ?? "") ? "el" : "en"}
          />
        </div>
      ) : null}
      {showFobAds ? (
        <TournamentAdsStrip
          ads={futureOfBilliardsAds}
          className="mt-6"
          showPoweredBy={false}
        />
      ) : null}
      {showMasterLeagueAds ? (
        <TournamentAdsStrip
          ads={masterLeagueAds}
          className="mt-6"
          showPoweredBy={false}
        />
      ) : null}
      {!embedded ? (
      <section className="mt-8">
        <details className="group rounded-[28px] border border-slate-200 bg-white shadow-[0_22px_80px_rgba(15,23,42,0.08)]">
          <summary className="flex cursor-pointer list-none flex-col gap-4 p-6 sm:p-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                Tournament Overview
              </div>
              <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                {tournamentTitle}
              </h2>
              <p className="mt-3 text-sm leading-7 text-slate-600 sm:text-[15px]">
                <RichDescription value={overviewParagraphs[0]} />
              </p>
            </div>
            <div className="flex flex-wrap gap-2 lg:max-w-[320px] lg:justify-end">
              {overviewFacts.slice(0, 3).map((item) => (
                <span
                  key={item.label}
                  className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600"
                >
                  {item.label}:{" "}
                  {item.href ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-slate-300 underline-offset-2 transition hover:text-slate-950 hover:decoration-slate-500"
                    >
                      {item.value}
                    </a>
                  ) : (
                    item.value
                  )}
                </span>
              ))}
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-950 transition group-open:bg-slate-950 group-open:text-white">
                More details
              </span>
            </div>
          </summary>

          <div className="border-t border-slate-200 px-6 pb-6 pt-5 sm:px-8 sm:pb-8">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.9fr)] lg:items-start">
              <div className="max-w-3xl">
                <div className="space-y-3 text-sm leading-7 text-slate-700 sm:text-[15px]">
                  {overviewParagraphs.slice(1).map((paragraph, index) => (
                    <p key={`overview-detail-${index}`}>{paragraph}</p>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap gap-3 text-sm">
                  <Link
                    href={tournamentsIndexHref}
                    className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-2 font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950"
                  >
                    Browse all tournaments
                  </Link>
                  {rankingSeriesHref ? (
                    <Link
                      href={rankingSeriesHref}
                      className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-2 font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950"
                    >
                      View ranking series
                    </Link>
                  ) : null}
                  {embedded ? (
                    <Link
                      href={fullPageHref}
                      className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-4 py-2 font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950"
                    >
                      Open full tournament page
                    </Link>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {overviewFacts.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4"
                  >
                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                      {item.label}
                    </div>
                    <div className="mt-2 text-sm font-semibold text-slate-950">
                      {item.href ? (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline decoration-slate-300 underline-offset-2 transition hover:text-blue-700 hover:decoration-blue-400"
                        >
                          {item.value}
                        </a>
                      ) : (
                        item.value
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Τα server-rendered τμήματα (τελική κατάταξη + συμμετέχοντες) ζουν μέσα
                στο ίδιο ανοιγόμενο «Tournament Overview» αντί σε δεύτερο κουτί. */}
            {seoSection ? (
              <div className="mt-8 border-t border-slate-200 pt-6">{seoSection}</div>
            ) : null}
          </div>
        </details>
      </section>
      ) : null}
      {showTournamentAds ? <TournamentAdsStrip /> : null}
      {showBackToTopButton ? (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-5 right-5 z-50 inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/70 bg-slate-950 text-white shadow-[0_14px_38px_rgba(15,23,42,0.28)] transition hover:-translate-y-0.5 hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 sm:bottom-7 sm:right-7"
          aria-label="Back to top"
          title="Back to top"
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

