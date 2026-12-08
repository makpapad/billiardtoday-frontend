import type {
  StrapiEventStage,
  StrapiGroup,
  StrapiResult,
  StrapiFinalResult,
  NormalizedEventStage,
  NormalizedGroupMatch,
  NormalizedGroupPlayer,
  NormalizedStageResult,
  NormalizedFinalResult,
  StageMatchGroup,
  PlayerRecord,
  GroupStanding,
} from "./types";
import type { EntryStageInfo, EntryTierRule } from "./entryHelpers";
import { entryTierFromSeed, lookupEntryStageForPlayer } from "./entryHelpers";
import { readArtisticSetSummary } from "./artisticSets";
import { getCountryCode, getCountryFlagCdnUrl, getCountryLabel } from "@/lib/countryFlags";
import { resolveMediaUrl } from "@/lib/mediaUrl";

export const toNumber = (value: unknown): number | null => {
  if (typeof value === "number" && !Number.isNaN(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
};

const looksLikeUtf8Mojibake = (value: string): boolean =>
  /[ÃÂ][\u0080-\u00FF]/.test(value) ||
  value.includes("Ã") ||
  value.includes("Â");

const repairUtf8Mojibake = (value: string): string => {
  if (!looksLikeUtf8Mojibake(value)) return value;
  try {
    const repaired = Buffer.from(value, "latin1").toString("utf8").trim();
    return repaired && repaired.includes("�") === false ? repaired : value;
  } catch {
    return value;
  }
};

export const toRelationArray = (value: unknown): unknown[] => {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (
    typeof value === "object" &&
    value !== null &&
    Array.isArray((value as { data?: unknown[] }).data)
  ) {
    return (value as { data?: unknown[] }).data ?? [];
  }
  return [];
};

export const normalizeEntity = <T extends Record<string, unknown>>(
  entity: unknown,
  fallbackId: string,
): T & { id: string; documentId: string } => {
  if (!entity || typeof entity !== "object") {
    return { id: fallbackId, documentId: fallbackId } as T & {
      id: string;
      documentId: string;
    };
  }

  const candidate = entity as Record<string, unknown>;
  const attributes =
    typeof candidate.attributes === "object" && candidate.attributes !== null
      ? (candidate.attributes as Record<string, unknown>)
      : candidate;

  const idValue =
    candidate.documentId ??
    attributes.documentId ??
    candidate.id ??
    attributes.id ??
    fallbackId;
  const documentId = attributes.documentId ?? candidate.documentId ?? idValue;

  return {
    ...attributes,
    id: `${idValue}`,
    documentId: `${documentId}`,
  } as T & { id: string; documentId: string };
};

export const normalizePlayer = (
  player: unknown,
  fallbackId: string,
  /** Εθνική διοργάνωση: το κύριο όνομα είναι το `full_name` (εθνικό), όχι το `full_name_en`. */
  preferNative = false,
): {
  id: number | null;
  name: string;
  nativeName: string | null;
  country: string | null;
  documentId: string | null;
  photoUrl: string | null;
} => {
  const source =
    player && typeof player === "object" && (player as { data?: unknown }).data
      ? (player as { data?: unknown }).data
      : player;
  const normalized = normalizeEntity<{
    id?: unknown;
    full_name?: unknown;
    full_name_en?: unknown;
  }>(source, fallbackId);

  const nameEn =
    typeof normalized.full_name_en === "string"
      ? repairUtf8Mojibake(normalized.full_name_en.trim())
      : "";
  const nativeName =
    typeof normalized.full_name === "string"
      ? repairUtf8Mojibake(normalized.full_name.trim())
      : "";
  const name = preferNative ? nativeName || nameEn : nameEn || nativeName;
  const country =
    typeof (normalized as { country?: unknown }).country === "string"
      ? (normalized as { country?: string }).country?.trim() || null
      : null;

  // Extract numeric id from the source
  const rawId =
    source && typeof source === "object" && "id" in source
      ? (source as { id?: unknown }).id
      : null;
  const numericId =
    typeof rawId === "number"
      ? rawId
      : typeof rawId === "string"
        ? parseInt(rawId, 10)
        : null;

  const photoRaw = (normalized as { photo_main?: unknown }).photo_main;
  const photoObject =
    photoRaw && typeof photoRaw === "object" && "url" in (photoRaw as Record<string, unknown>)
      ? (photoRaw as { url?: unknown })
      : null;
  const photoUrl = resolveMediaUrl(
    typeof photoObject?.url === "string" ? photoObject.url : null,
  );

  return {
    id: numericId && !Number.isNaN(numericId) ? numericId : null,
    name,
    // Δεύτερη γραμμή: η άλλη γλώσσα (σε εθνική διοργάνωση δείχνει το διεθνές όνομα).
    nativeName: (preferNative ? nameEn : nativeName) || null,
    country,
    documentId: normalized.documentId ?? null,
    photoUrl,
  };
};

export const normalizeGroup = (
  group: unknown,
  fallbackId: string,
  preferNative = false,
): NormalizedGroupMatch => {
  const normalized = normalizeEntity<StrapiGroup>(group, fallbackId);

  const localPlayer = (side: "player1" | "player2") => {
    const key = (normalized as Record<string, unknown>)[`${side}_local_key`];
    if (typeof key !== "string" || !key.trim()) return null;
    const name = (normalized as Record<string, unknown>)[`${side}_local_name`];
    const country = (normalized as Record<string, unknown>)[`${side}_local_country`];
    return {
      id: null,
      documentId: key,
      full_name: typeof name === "string" ? name : "Club player",
      full_name_en: typeof name === "string" ? name : "Club player",
      country: typeof country === "string" ? country : null,
    };
  };

  // Πλευρά αγώνα: σχέση player, αλλιώς τοπικό όνομα (local_name). Η θέση αναμονής
  // (`eoaa-slot:…`) σημαίνεται ώστε να μη θεωρείται αθλητής (κατάταξη/συμμετέχοντες).
  const normalizeSidePlayer = (
    side: "player1" | "player2",
    fallbackId: string,
  ) => {
    const localKey = (normalized as Record<string, unknown>)[
      `${side}_local_key`
    ];
    const placeholder = isPlaceholderLocalKey(localKey);
    const local = localPlayer(side);
    const relationship = normalizePlayer(normalized[side] ?? local, fallbackId, preferNative);
    // Κενή σχέση (π.χ. θέση αναμονής): το εμφανιζόμενο όνομα είναι το local_name.
    const resolved =
      !relationship.name && local
        ? normalizePlayer(local, fallbackId, preferNative)
        : relationship;
    return { ...resolved, placeholder };
  };

  const player1 = normalizeSidePlayer("player1", `${normalized.id}-p1`);
  const player2 = normalizeSidePlayer("player2", `${normalized.id}-p2`);

  return {
    id: normalized.id,
    documentId: normalized.documentId,
    number: toNumber(normalized.number),
    label:
      typeof (normalized as Record<string, unknown>).group_label === "string"
        ? ((normalized as Record<string, unknown>).group_label as string).trim() || null
        : null,
    matchNumber: toNumber(normalized.match_number),
    round: typeof normalized.round === "string" ? normalized.round : null,
    // Η ώρα του αγώνα: `date_time` (ISO), αλλιώς `date` (+ `time` όταν υπάρχει) — το snapshot
    // της ΕΟΑΑ στέλνει πλέον και τα δύο ξεχωριστά. Χωρίς κανένα από τα δύο, μένει null και η
    // «μέρα» του αγώνα βγαίνει από το χρονοδιάγραμμα.
    dateTime: (() => {
      if (typeof normalized.date_time === "string" && normalized.date_time.trim()) {
        return normalized.date_time;
      }
      const rawDate = (normalized as Record<string, unknown>).date;
      if (typeof rawDate !== "string" || !rawDate.trim()) return null;
      const rawTime = (normalized as Record<string, unknown>).time;
      return typeof rawTime === "string" && /^\d{1,2}:\d{2}/.test(rawTime.trim())
        ? `${rawDate.trim().slice(0, 10)}T${rawTime.trim()}`
        : rawDate.trim();
    })(),
    player1: {
      id: player1.id,
      name: player1.name,
      nativeName: player1.nativeName,
      country: player1.country,
      photoUrl: player1.photoUrl,
      documentId: player1.documentId,
      points: toNumber(normalized.player1_points),
      matchPoints:
        toNumber(normalized.player1_match_points_override) ??
        toNumber(normalized.player1_match_points),
      innings: toNumber(normalized.player1_innings),
      highRun: toNumber(normalized.player1_high_run),
      highRun2: toNumber(normalized.player1_high_run_2),
      drawPosition: toNumber((normalized as Record<string, unknown>).player1_draw_position),
      ffType: toNumber((normalized as Record<string, unknown>).ff_type_player1),
      placeholder: player1.placeholder,
    },
    player2: {
      id: player2.id,
      name: player2.name,
      nativeName: player2.nativeName,
      country: player2.country,
      photoUrl: player2.photoUrl,
      documentId: player2.documentId,
      points: toNumber(normalized.player2_points),
      matchPoints:
        toNumber(normalized.player2_match_points_override) ??
        toNumber(normalized.player2_match_points),
      innings: toNumber(normalized.player2_innings),
      highRun: toNumber(normalized.player2_high_run),
      highRun2: toNumber(normalized.player2_high_run_2),
      drawPosition: toNumber((normalized as Record<string, unknown>).player2_draw_position),
      ffType: toNumber((normalized as Record<string, unknown>).ff_type_player2),
      placeholder: player2.placeholder,
    },
    inningsDetail: normalized.inningsDetail,
    matchSheetJson: normalized.matchSheetJson,
  };
};

export const normalizeResult = (
  result: unknown,
  fallbackId: string,
  preferNative = false,
): NormalizedStageResult => {
  const normalized = normalizeEntity<StrapiResult>(result, fallbackId);
  const normalizedRecord = normalized as typeof normalized & { source?: unknown };
  const qualifiedRaw = (normalized as typeof normalized & { qualified?: unknown }).qualified;
  const qualificationTypeRaw = (normalized as typeof normalized & { qualification_type?: unknown }).qualification_type;
  const localPlayer =
    typeof (normalized as Record<string, unknown>).local_player_key === "string"
      ? {
          id: null,
          documentId: (normalized as Record<string, unknown>).local_player_key,
          full_name:
            typeof (normalized as Record<string, unknown>).local_player_name === "string"
              ? (normalized as Record<string, unknown>).local_player_name
              : "Club player",
          full_name_en:
            typeof (normalized as Record<string, unknown>).local_player_name === "string"
              ? (normalized as Record<string, unknown>).local_player_name
              : "Club player",
          country:
            typeof (normalized as Record<string, unknown>).local_player_country === "string"
              ? (normalized as Record<string, unknown>).local_player_country
              : null,
        }
      : null;
  const player = normalizePlayer(normalized.player ?? localPlayer, `${normalized.id}-player`, preferNative);

  return {
    id: normalized.id,
    documentId: normalized.documentId,
    playerId: player.id,
    playerDocumentId: player.documentId,
    playerName: player.name,
    playerNativeName: player.nativeName ?? null,
    playerCountry: player.country ?? null,
    playerPhotoUrl: player.photoUrl ?? null,
    matchPoints: toNumber(normalized.match_points),
    points: toNumber(normalized.points),
    innings: toNumber(normalized.innings),
    bestAverage: toNumber((normalized as typeof normalized & { best_average?: unknown }).best_average),
    highRun: toNumber(normalized.high_run),
    highRun2: toNumber(normalized.high_run_2),
    setPoints: toNumber((normalized as typeof normalized & { set_points?: unknown }).set_points),
    setsWon: toNumber((normalized as Record<string, unknown>).sets_won),
    setsLost: toNumber((normalized as Record<string, unknown>).sets_lost),
    groupNumber: toNumber(normalized.group_number),
    groupPosition: toNumber(normalized.group_position),
    finalPosition: toNumber(normalized.final_position),
    qualified: typeof qualifiedRaw === "boolean" ? qualifiedRaw : null,
    qualificationType: typeof qualificationTypeRaw === "string" ? qualificationTypeRaw : null,
    source: typeof normalizedRecord.source === "string" ? normalizedRecord.source : null,
  };
};

export const normalizeFinalResult = (
  result: unknown,
  fallbackId: string,
  preferNative = false,
): NormalizedFinalResult => {
  const normalized = normalizeEntity<StrapiFinalResult>(result, fallbackId);
  const player = normalizePlayer(normalized.player, `${normalized.id}-player`, preferNative);

  return {
    id: normalized.id,
    documentId: normalized.documentId,
    position: toNumber(normalized.position),
    playerId: player.id,
    playerDocumentId: player.documentId ?? null,
    playerName: player.name,
    playerCountry: player.country ?? null,
    playerPhotoUrl: player.photoUrl ?? null,
    matchPoints: toNumber((normalized as typeof normalized & { match_points?: unknown }).match_points),
    bestAverage: toNumber(normalized.best_average),
    bestGame: toNumber((normalized as typeof normalized & { best_game?: unknown }).best_game),
    caroms: toNumber(normalized.caroms),
    points: toNumber(normalized.points),
    innings: toNumber(normalized.innings),
    highRun: toNumber(normalized.high_run),
    highRun2: toNumber(normalized.high_run_2),
    setsWon: toNumber((normalized as Record<string, unknown>).sets_won),
    setsLost: toNumber((normalized as Record<string, unknown>).sets_lost),
    rankingPoints: toNumber(normalized.ranking_points),
    penalty: toNumber(normalized.penalty),
    finalPoints: toNumber(normalized.final_points),
  };
};

export const formatDateValue = (value: string | null): string | null => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString();
};

export const formatDateRange = (
  start: string | null,
  end: string | null,
): string | null => {
  const startText = formatDateValue(start);
  const endText = formatDateValue(end);
  if (startText && endText) {
    if (startText === endText) return startText;
    return `${startText} – ${endText}`;
  }
  return startText ?? endText ?? null;
};

export const formatDateForTable = (value: string | null): string => {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString();
};

export const formatNumberValue = (value: number | null): string => {
  if (value === null || Number.isNaN(value)) return "-";
  return `${value}`;
};

export const getMatchOutcome = (
  player: NormalizedGroupPlayer,
  opponent: NormalizedGroupPlayer,
): "W" | "L" | "D" | null => {
  const isUnplayed =
    (player.matchPoints ?? 0) === 0 &&
    (opponent.matchPoints ?? 0) === 0 &&
    (player.points ?? 0) === 0 &&
    (opponent.points ?? 0) === 0 &&
    (player.innings ?? 0) === 0 &&
    (opponent.innings ?? 0) === 0 &&
    (player.highRun ?? 0) === 0 &&
    (opponent.highRun ?? 0) === 0 &&
    (player.highRun2 ?? 0) === 0 &&
    (opponent.highRun2 ?? 0) === 0;
  if (isUnplayed) return null;
  if (player.matchPoints === null || opponent.matchPoints === null) return null;
  if (player.matchPoints > opponent.matchPoints) return "W";
  if (player.matchPoints < opponent.matchPoints) return "L";
  return "D";
};

export const getMatchRowClass = (outcome: "W" | "L" | "D" | null): string => {
  if (outcome === "W") return "bg-emerald-100/80 dark:bg-emerald-900/30";
  if (outcome === "L") return "bg-rose-100/80 dark:bg-rose-900/30";
  return "bg-gray-50 dark:bg-gray-800/50";
};

export const getDateCellClass = (): string => {
  return "bg-amber-50 dark:bg-amber-900/20";
};

export const compareDateTime = (a: string | null, b: string | null): number => {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const dateA = new Date(a);
  const dateB = new Date(b);
  if (!Number.isNaN(dateA.getTime()) && !Number.isNaN(dateB.getTime())) {
    return dateA.getTime() - dateB.getTime();
  }
  return a.localeCompare(b);
};

export const buildStageMatchGroups = (
  groups: NormalizedGroupMatch[],
): StageMatchGroup[] => {
  const grouped: Record<string, StageMatchGroup> = {};

  groups.forEach((match, index) => {
    // KO rounds reuse the same match numbers across rounds (QF 1-4, SF 1-2,
    // F 1) — a named round separates them so they never merge into one group.
    // Numeric "rounds" (e.g. imported group matches carrying a global match id
    // like 4, 13, 22) must NOT split a round-robin group into per-match rows.
    const namedRound =
      match.round && !/^\d+$/.test(match.round.trim())
        ? match.round.trim()
        : null;
    const key =
      match.number !== null
        ? namedRound
          ? `${namedRound}-${match.number}`
          : `${match.number}`
        : namedRound
          ? `${namedRound}-${match.id}`
          : match.id;
    if (!grouped[key]) {
      grouped[key] = {
        key,
        number: match.number ?? null,
        label: match.label ?? null,
        matches: [],
      };
    }

    grouped[key].matches.push({
      key: match.id ?? `${key}-match-${index}`,
      matchDocumentId: match.documentId ?? null,
      matchNumber: match.matchNumber,
      round: match.round,
      dateTime: match.dateTime,
      inningsDetail: match.inningsDetail,
      matchSheetJson: match.matchSheetJson,
      top: {
        player: match.player1,
        outcome: getMatchOutcome(match.player1, match.player2),
      },
      bottom: {
        player: match.player2,
        outcome: getMatchOutcome(match.player2, match.player1),
      },
    });
  });

  return Object.values(grouped)
    .map((group) => ({
      ...group,
      matches: group.matches.sort((a, b) => {
        if (
          a.matchNumber !== null &&
          b.matchNumber !== null &&
          a.matchNumber !== b.matchNumber
        ) {
          return a.matchNumber - b.matchNumber;
        }
        if (a.matchNumber !== null) return -1;
        if (b.matchNumber !== null) return 1;
        return compareDateTime(a.dateTime, b.dateTime);
      }),
    }))
    .sort((a, b) => {
      if (a.number !== null && b.number !== null) return a.number - b.number;
      if (a.number !== null) return -1;
      if (b.number !== null) return 1;
      return a.key.localeCompare(b.key);
    });
};

export const formatStageGroupCellLabel = (
  label: string | null | undefined,
): string | null => {
  if (typeof label !== "string") return null;
  const trimmed = label.trim();
  if (!trimmed) return null;
  const suffix = trimmed.replace(/^group\s+/i, "").trim();
  return suffix || null;
};

export const formatAverage = (
  points: number | null,
  innings: number | null,
): string => {
  if (points === null || innings === null || innings === 0) return "-";
  const result = points / innings;
  if (!Number.isFinite(result)) return "-";
  
  return formatTruncatedNumber(result, 3);
};

export const formatTruncatedNumber = (
  value: number | null,
  digits = 3,
): string => {
  if (value === null || Number.isNaN(value)) return "-";
  const factor = Math.pow(10, digits);
  const truncated = Math.trunc(value * factor) / factor;
  return truncated.toFixed(digits);
};

export const formatOutcomeLabel = (outcome: "W" | "L" | "D" | null): string => {
  if (!outcome) return "-";
  if (outcome === "W") return "W";
  if (outcome === "L") return "L";
  return "D";
};

export const aggregateRecord = (
  record: PlayerRecord,
  outcome: "W" | "L" | "D" | null,
): PlayerRecord => {
  if (outcome === "W") return { ...record, wins: record.wins + 1 };
  if (outcome === "L") return { ...record, losses: record.losses + 1 };
  if (outcome === "D") return { ...record, draws: record.draws + 1 };
  return record;
};

export const isDynamicPlaceholderName = (
  value: string | null | undefined,
): boolean => {
  const normalized = String(value || "").trim();
  return /^(Winner|Loser)_M\d+$/i.test(normalized) || /^[A-Z]+_Player_\d+$/i.test(normalized);
};

/**
 * `eoaa-slot:<roundId>:<seat>` = θέση ομίλου που περιμένει πρόκριση (ΕΟΑΑ) και
 * `eoaa-pos:<roundId>:<matchId>:<a|b>` = θέση μέσα στον όμιλο («Ηττημένος/Νικητής αγώνα 1»),
 * σε αντίθεση με πραγματικό αθλητή (`eoaa-p:<id>` / `slot:<roundId>:<seat>`).
 */
export const PLACEHOLDER_LOCAL_KEY_PREFIX = "eoaa-slot:";
export const POSITION_LOCAL_KEY_PREFIX = "eoaa-pos:";

export const isPlaceholderLocalKey = (value: unknown): boolean => {
  if (typeof value !== "string") return false;
  const key = value.trim();
  return (
    key.startsWith(PLACEHOLDER_LOCAL_KEY_PREFIX) ||
    key.startsWith(POSITION_LOCAL_KEY_PREFIX)
  );
};

export const isDynamicPlaceholderPlayer = (
  player: Pick<NormalizedGroupPlayer, "name" | "documentId"> & {
    placeholder?: boolean;
  },
): boolean => {
  // Θέση αναμονής (π.χ. «Πρόκριση PPPPQ · θέση 13») δεν είναι αθλητής.
  if (player.placeholder === true) return true;
  const name = String(player.name || "").trim();
  const documentId = String(player.documentId || "").trim();
  if (!name && !documentId) return true;
  return isDynamicPlaceholderName(name) || isDynamicPlaceholderName(documentId);
};

/**
 * Κλειδιά των θέσεων αναμονής ενός ομίλου, όπως τα κλειδώνουν οι πίνακες
 * κατάταξης (documentId ή όνομα+χώρα) — για να φιλτράρονται γραμμές που δεν
 * ανήκουν σε αθλητή.
 */
export const groupPlaceholderPlayerKeys = (
  matches: StageMatchGroup["matches"],
): Set<string> => {
  const keys = new Set<string>();
  matches.forEach((match) => {
    [match.top.player, match.bottom.player].forEach((player) => {
      if (player.placeholder !== true) return;
      keys.add(player.documentId || `${player.name}-${player.country || "xx"}`);
    });
  });
  return keys;
};

export const hasPlayedStageMatch = (
  match: StageMatchGroup["matches"][number],
): boolean =>
  [match.top, match.bottom].some(
    (entry) =>
      !isDynamicPlaceholderPlayer(entry.player) &&
      (entry.player.ffType !== null ||
        entry.outcome !== null ||
        (entry.player.points ?? 0) > 0 ||
        (entry.player.innings ?? 0) > 0 ||
        (entry.player.highRun ?? 0) > 0 ||
        (entry.player.highRun2 ?? 0) > 0 ||
        (entry.player.matchPoints ?? 0) > 0),
  );

export type BuildGroupStandingsOptions = {
  artistic?: boolean;
  /**
   * CEB Artistic 2026-2027 (best of 5 sets): adds the sets won/lost criteria
   * right after the match points (MP -> sets won -> sets lost -> % -> best run).
   */
  artisticSets?: boolean;
  suppressBestAverage?: boolean;
  entryStageByPlayerKey?: Map<string, EntryStageInfo>;
  playerSeedByDocumentId?: Map<string, number>;
  entryTierRule?: EntryTierRule | null;
};

/**
 * ΣΕΙΡΑ ΦΥΛΛΟΥ ΟΤΑΝ ΔΕΝ ΥΠΑΡΧΕΙ ΑΠΟΤΕΛΕΣΜΑ.
 *
 * Όταν όλα τα κριτήρια (πόντοι, μ.ό., σερί) είναι ίσα — δηλαδή πριν παιχτεί ο όμιλος — η σειρά
 * έπεφτε στο επώνυμο, δηλαδή αλφαβητικά, ενώ ο χειριστής περιμένει τη σειρά της κλήρωσης
 * (ΑΘΛΗΤΗΣ 1/2/3). Αν η εφαρμογή έχει στείλει θέση, κερδίζει αυτή· αλλιώς επώνυμο όπως πριν.
 *
 * ΣΕΙΡΑ ΦΥΛΛΟΥ ΟΤΑΝ Η ΕΦΑΡΜΟΓΗ ΔΕΝ ΕΣΤΕΙΛΕ ΘΕΣΕΙΣ.
 *
 * Αν μια δημοσίευση φτάσει χωρίς `player1/2_draw_position` (π.χ. από παλιότερη έκδοση της
 * εφαρμογής), η σειρά έπεφτε στο επώνυμο — αλφαβητικά. Η δομή όμως των αγώνων κρύβει τη σειρά:
 * ο παίκτης που περιμένει (θέση 1) παίζει στους αγώνες 2 και 3, ενώ ο 1ος αγώνας έχει τις
 * θέσεις 2 και 3. Τη βγάζουμε από εκεί, ώστε η σειρά να μένει σωστή και χωρίς τις θέσεις.
 */
export const deriveDrawPositionByName = (
  matches: StageMatchGroup["matches"],
): Map<string, number> => {
  const positions = new Map<string, number>();
  const ordered = [...matches].sort(
    (a, b) => (a.matchNumber ?? 0) - (b.matchNumber ?? 0),
  );
  const firstMatch = ordered.find(
    (match) =>
      match.top.player.name &&
      match.bottom.player.name &&
      !match.top.player.placeholder &&
      !match.bottom.player.placeholder,
  );
  if (!firstMatch) return positions;
  const firstSide = firstMatch.top.player.name;
  const secondSide = firstMatch.bottom.player.name;
  const waiting = new Set<string>();
  for (const match of ordered) {
    if (match === firstMatch) continue;
    for (const side of [match.top, match.bottom]) {
      const name = side.player.name;
      if (!name || side.player.placeholder) continue;
      if (name !== firstSide && name !== secondSide) waiting.add(name);
    }
  }
  if (waiting.size !== 1) return positions;
  /*
   * ΟΜΙΛΟΣ ΜΕ ΖΕΥΓΑΡΙ ΙΔΙΑΣ ΧΩΡΑΣ: όταν οι δύο του 1ου αγώνα είναι συμπατριώτες, το φύλλο τους
   * γράφει 1 και 2 (παίζουν πρώτοι) και τον τρίτο παίκτη 3 — δεν είναι αυτός «θέση 1» που περιμένει
   * (π.χ. UMB Q G: KIRAZ 1, ORAK 2, JORISSEN 3 / Q K: CHA 1, HWANG 2, GARCIA 3).
   * Χωρίς αυτό η σειρά έβγαινε JORISSEN, KIRAZ, ORAK.
   */
  const firstCountry = firstMatch.top.player.country || null;
  const secondCountry = firstMatch.bottom.player.country || null;
  const sameCountryPair =
    Boolean(firstCountry) && firstCountry === secondCountry;
  if (sameCountryPair) {
    positions.set(firstSide, 1);
    positions.set(secondSide, 2);
    positions.set([...waiting][0], 3);
    return positions;
  }
  positions.set(firstSide, 2);
  positions.set(secondSide, 3);
  positions.set([...waiting][0], 1);
  return positions;
};

const deriveMissingDrawPositions = (
  standings: GroupStanding[],
  matches: StageMatchGroup["matches"],
): GroupStanding[] => {
  if (!standings.some((standing) => typeof standing.drawPosition !== "number")) {
    return standings;
  }
  const positions = deriveDrawPositionByName(matches);
  if (positions.size === 0) return standings;
  return standings.map((standing) =>
    typeof standing.drawPosition === "number"
      ? standing
      : { ...standing, drawPosition: positions.get(standing.playerName) ?? null },
  );
};

const compareDrawThenName = (a: GroupStanding, b: GroupStanding): number => {
  const drawA = typeof a.drawPosition === "number" ? a.drawPosition : null;
  const drawB = typeof b.drawPosition === "number" ? b.drawPosition : null;
  if (drawA !== null && drawB !== null && drawA !== drawB) return drawA - drawB;
  return a.playerName.localeCompare(b.playerName);
};

export const buildGroupStandings = (
  matches: StageMatchGroup["matches"],
  options?: BuildGroupStandingsOptions,
): GroupStanding[] => {
  const artistic = options?.artistic === true;
  const artisticSets = options?.artisticSets === true;
  const suppressBestAverage = options?.suppressBestAverage === true;
  const entryStageByPlayerKey = options?.entryStageByPlayerKey;
  const playerSeedByDocumentId = options?.playerSeedByDocumentId;
  const entryTierRule = options?.entryTierRule ?? null;
  const truncateTo3Decimals = (value: number): number =>
    Math.trunc(value * 1000) / 1000;
  const computeArtisticPercentage = (
    points: number | null | undefined,
    possiblePoints: number | null | undefined,
  ): number => {
    const succeededPoints =
      typeof points === "number" && Number.isFinite(points) ? points : 0;
    const totalPossiblePoints =
      typeof possiblePoints === "number" && Number.isFinite(possiblePoints)
        ? possiblePoints
        : 0;

    if (succeededPoints <= 0 || totalPossiblePoints <= 0) return 0;

    const pct = (succeededPoints * 100) / totalPossiblePoints;
    return Number.isFinite(pct) ? truncateTo3Decimals(pct) : 0;
  };
  const compareArtisticMetrics = (
    a: GroupStanding,
    b: GroupStanding,
    compareOptions?: { includeHighRun?: boolean; includeMatchPoints?: boolean },
  ): number => {
    const includeMatchPoints = compareOptions?.includeMatchPoints !== false;
    const includeHighRun = compareOptions?.includeHighRun !== false;

    if (includeMatchPoints && a.totalMatchPoints !== b.totalMatchPoints) {
      return b.totalMatchPoints - a.totalMatchPoints;
    }

    const pctA = computeArtisticPercentage(a.totalPoints, a.totalInnings);
    const pctB = computeArtisticPercentage(b.totalPoints, b.totalInnings);
    if (pctA !== pctB) return pctB - pctA;

    if (includeHighRun) {
      const highRunA = a.highRun ?? -1;
      const highRunB = b.highRun ?? -1;
      if (highRunA !== highRunB) return highRunB - highRunA;
    }

    return compareDrawThenName(a, b);
  };
  /**
   * CEB Artistic 2026-2027 order: match points -> sets won -> sets lost -> % ->
   * best run. Applied only for the sets-based artistic ruleset; every other
   * discipline keeps the metrics-based comparator above.
   */
  const compareArtisticSetsMetrics = (
    a: GroupStanding,
    b: GroupStanding,
    compareOptions?: { includeHighRun?: boolean },
  ): number => {
    if (a.totalMatchPoints !== b.totalMatchPoints) {
      return b.totalMatchPoints - a.totalMatchPoints;
    }

    const setsWonA = a.setsWon ?? 0;
    const setsWonB = b.setsWon ?? 0;
    if (setsWonA !== setsWonB) return setsWonB - setsWonA;

    const setsLostA = a.setsLost ?? 0;
    const setsLostB = b.setsLost ?? 0;
    if (setsLostA !== setsLostB) return setsLostA - setsLostB;

    return compareArtisticMetrics(a, b, {
      includeMatchPoints: false,
      includeHighRun: compareOptions?.includeHighRun,
    });
  };
  const resolveArtisticDirectComparison = (
    standings: GroupStanding[],
    primaryCompare: (a: GroupStanding, b: GroupStanding) => number = (a, b) =>
      compareArtisticMetrics(a, b),
  ): GroupStanding[] => {
    const compareForTieBreak = (a: GroupStanding, b: GroupStanding): number =>
      artisticSets
        ? compareArtisticSetsMetrics(a, b, { includeHighRun: false })
        : compareArtisticMetrics(a, b, { includeHighRun: false });
    const resolved: GroupStanding[] = [];
    let index = 0;

    while (index < standings.length) {
      const current = standings[index];
      const tiedBlock = [current];
      let nextIndex = index + 1;

      while (
        nextIndex < standings.length &&
        compareForTieBreak(current, standings[nextIndex]) === 0
      ) {
        tiedBlock.push(standings[nextIndex]);
        nextIndex += 1;
      }

      if (tiedBlock.length === 1) {
        resolved.push(current);
        index = nextIndex;
        continue;
      }

      const tiedKeys = new Set(tiedBlock.map((standing) => standing.key));
      const directStats = new Map<
        string,
        {
          totalMatchPoints: number;
          totalPoints: number;
          totalInnings: number;
          setsWon: number;
          setsLost: number;
        }
      >(
        tiedBlock.map((standing) => [
          standing.key,
          { totalMatchPoints: 0, totalPoints: 0, totalInnings: 0, setsWon: 0, setsLost: 0 },
        ]),
      );

      matches.forEach((match) => {
        const topKey = match.top.player.documentId ?? `${match.top.player.name}-top`;
        const bottomKey =
          match.bottom.player.documentId ?? `${match.bottom.player.name}-bottom`;
        if (!tiedKeys.has(topKey) || !tiedKeys.has(bottomKey)) return;

        const topStats = directStats.get(topKey);
        const bottomStats = directStats.get(bottomKey);
        if (!topStats || !bottomStats) return;

        topStats.totalMatchPoints += match.top.player.matchPoints ?? 0;
        topStats.totalPoints += match.top.player.points ?? 0;
        topStats.totalInnings += match.top.player.innings ?? 0;

        bottomStats.totalMatchPoints += match.bottom.player.matchPoints ?? 0;
        bottomStats.totalPoints += match.bottom.player.points ?? 0;
        bottomStats.totalInnings += match.bottom.player.innings ?? 0;

        if (artisticSets) {
          const summary = readArtisticSetSummary(match.matchSheetJson ?? match.inningsDetail, {
            player1_points: match.top.player.points,
            player2_points: match.bottom.player.points,
            player1_innings: match.top.player.innings,
            player2_innings: match.bottom.player.innings,
          });
          if (summary.setsWon) {
            topStats.setsWon += summary.setsWon.player1;
            topStats.setsLost += summary.setsWon.player2;
            bottomStats.setsWon += summary.setsWon.player2;
            bottomStats.setsLost += summary.setsWon.player1;
          }
        }
      });

      const sortedBlock = [...tiedBlock].sort((left, right) => {
        const leftDirect = directStats.get(left.key);
        const rightDirect = directStats.get(right.key);

        if (leftDirect && rightDirect) {
          if (leftDirect.totalMatchPoints !== rightDirect.totalMatchPoints) {
            return rightDirect.totalMatchPoints - leftDirect.totalMatchPoints;
          }

          if (artisticSets && leftDirect.setsWon !== rightDirect.setsWon) {
            return rightDirect.setsWon - leftDirect.setsWon;
          }

          if (artisticSets && leftDirect.setsLost !== rightDirect.setsLost) {
            return leftDirect.setsLost - rightDirect.setsLost;
          }

          const directPctLeft = computeArtisticPercentage(
            leftDirect.totalPoints,
            leftDirect.totalInnings,
          );
          const directPctRight = computeArtisticPercentage(
            rightDirect.totalPoints,
            rightDirect.totalInnings,
          );
          if (directPctLeft !== directPctRight) {
            return directPctRight - directPctLeft;
          }
        }

        return primaryCompare(left, right);
      });

      resolved.push(...sortedBlock);
      index = nextIndex;
    }

    return resolved;
  };
  if (!matches.some(hasPlayedStageMatch)) {
    return [];
  }

  const players = matches.reduce<Record<string, GroupStanding>>(
    (acc, match) => {
      const applyEntry = (
        entry: typeof match.top,
        position: "top" | "bottom",
        side: "player1" | "player2",
      ) => {
        // Θέση αναμονής (placeholder) ή «Winner_M…»: ποτέ γραμμή κατάταξης.
        if (entry.player.placeholder === true || isDynamicPlaceholderPlayer(entry.player)) return;

        const key =
          entry.player.documentId ?? `${entry.player.name}-${position}`;
        if (!acc[key]) {
                  acc[key] = {
                    key,
                    playerId: entry.player.id,
                    playerDocumentId: entry.player.documentId ?? undefined,
                    playerName: entry.player.name,
                    playerNativeName: entry.player.nativeName ?? null,
                    playerCountry: entry.player.country ?? null,
                    playerPhotoUrl: entry.player.photoUrl ?? null,
                    record: { wins: 0, draws: 0, losses: 0 },
                    totalMatchPoints: 0,
                    totalPoints: 0,
                    totalInnings: 0,
                    average: null,
                    bestAverage: null,
                    highRun: null,
                    highRun2: null,
                    setsWon: 0,
                    setsLost: 0,
                    place: 0,
                    drawPosition:
                      typeof entry.player.drawPosition === "number"
                        ? entry.player.drawPosition
                        : null,
                    entryStage: entryStageByPlayerKey
                      ? lookupEntryStageForPlayer(entryStageByPlayerKey, entry.player)
                      : undefined,
                    entryTier:
                      playerSeedByDocumentId && entryTierRule
                        ? entryTierFromSeed(
                            playerSeedByDocumentId.get(entry.player.documentId ?? ""),
                            entryTierRule,
                          )
                        : undefined,
                  };
                }

        const current = acc[key];
        const hasPlayedEntry =
          entry.outcome !== null ||
          (entry.player.points ?? 0) > 0 ||
          (entry.player.innings ?? 0) > 0 ||
          (entry.player.highRun ?? 0) > 0 ||
          (entry.player.highRun2 ?? 0) > 0 ||
          (entry.player.matchPoints ?? 0) > 0;
        const entryAverage =
          typeof entry.player.points === "number" &&
          typeof entry.player.innings === "number" &&
          entry.player.innings > 0
            ? truncateTo3Decimals(entry.player.points / entry.player.innings)
            : null;
        const bestAverageCandidate =
          artistic
            ? entryAverage
            : suppressBestAverage
            ? null
            : (entry.outcome === "W" || entry.outcome === "D") &&
          typeof entry.player.points === "number" &&
          typeof entry.player.innings === "number" &&
          entry.player.innings > 0
            ? truncateTo3Decimals(entry.player.points / entry.player.innings)
            : null;
        let setsWonDelta = 0;
        let setsLostDelta = 0;
        if (artisticSets && hasPlayedEntry) {
          const summary = readArtisticSetSummary(match.matchSheetJson ?? match.inningsDetail, {
            player1_points: match.top.player.points,
            player2_points: match.bottom.player.points,
            player1_innings: match.top.player.innings,
            player2_innings: match.bottom.player.innings,
          });
          if (summary.setsWon) {
            setsWonDelta = side === "player1" ? summary.setsWon.player1 : summary.setsWon.player2;
            setsLostDelta = side === "player1" ? summary.setsWon.player2 : summary.setsWon.player1;
          }
        }
        acc[key] = {
          ...current,
          record: aggregateRecord(current.record, entry.outcome),
          totalMatchPoints:
            current.totalMatchPoints +
            (hasPlayedEntry ? (entry.player.matchPoints ?? 0) : 0),
          totalPoints: current.totalPoints + (entry.player.points ?? 0),
          totalInnings: current.totalInnings + (entry.player.innings ?? 0),
          bestAverage:
            bestAverageCandidate === null
              ? current.bestAverage
              : Math.max(current.bestAverage ?? 0, bestAverageCandidate),
          highRun: Math.max(current.highRun ?? 0, entry.player.highRun ?? 0),
          highRun2: Math.max(current.highRun2 ?? 0, entry.player.highRun2 ?? 0),
          setsWon: (current.setsWon ?? 0) + setsWonDelta,
          setsLost: (current.setsLost ?? 0) + setsLostDelta,
        };
      };

      applyEntry(match.top, "top", "player1");
      applyEntry(match.bottom, "bottom", "player2");

      return acc;
    },
    {},
  );

  const standings = deriveMissingDrawPositions(
    Object.values(players).map((standing) => {
    const averageValue =
      standing.totalInnings > 0
        ? truncateTo3Decimals(standing.totalPoints / standing.totalInnings)
        : null;
    const bestAverageValue = standing.bestAverage;
    const bestHighRun = standing.highRun;
    const bestHighRun2 = standing.highRun2;
    return {
      ...standing,
      average: averageValue,
      bestAverage: bestAverageValue,
      highRun: bestHighRun,
      highRun2: bestHighRun2,
    };
    }),
    matches,
  );

  const sortedStandings = artistic
    ? resolveArtisticDirectComparison(
        [...standings].sort((a, b) =>
          artisticSets ? compareArtisticSetsMetrics(a, b) : compareArtisticMetrics(a, b),
        ),
        (a, b) => (artisticSets ? compareArtisticSetsMetrics(a, b) : compareArtisticMetrics(a, b)),
      )
    : [...standings].sort((a, b) => {
        if (a.totalMatchPoints !== b.totalMatchPoints)
          return b.totalMatchPoints - a.totalMatchPoints;
        const avgA = a.average ?? -1;
        const avgB = b.average ?? -1;
        if (avgA !== avgB) return avgB - avgA;
        const bestAvgA = a.bestAverage ?? -1;
        const bestAvgB = b.bestAverage ?? -1;
        if (bestAvgA !== bestAvgB) return bestAvgB - bestAvgA;
        const highRunA = a.highRun ?? -1;
        const highRunB = b.highRun ?? -1;
        if (highRunA !== highRunB) return highRunB - highRunA;
        const highRun2A = a.highRun2 ?? -1;
        const highRun2B = b.highRun2 ?? -1;
        if (highRun2A !== highRun2B) return highRun2B - highRun2A;
        return compareDrawThenName(a, b);
      });

  return sortedStandings.map((standing, index) => ({
    ...standing,
    place: index + 1,
  }));
};

export const formatRecord = (record: PlayerRecord): string =>
  `${record.wins}-${record.draws}-${record.losses}`;

/**
 * Bucket id for grouping/filtering players by country across mixed formats
 * ("BE", "belgium", "Greece", "Ελλάδα", …). Prefers the ISO code when the
 * raw value resolves to one, otherwise falls back to the normalized raw text.
 */
export const resolveCountryBucketId = (
  countryRaw: string | null | undefined,
): string | null => {
  if (!countryRaw) return null;
  const trimmed = countryRaw.trim();
  if (!trimmed) return null;
  const code = getCountryCode(trimmed);
  if (code) return `code:${code}`;
  const normalized = trimmed.toLowerCase();
  return normalized ? `raw:${normalized}` : null;
};

/* ------------------------------------------------------------------ */
/* Stage by-country qualifier stats (shared by the events UI card and  */
/* the social/OG image renderer — keep the two in sync)                */
/* ------------------------------------------------------------------ */

export type StageCountryStatRow = {
  id: string;
  label: string;
  flagUrl: string | null;
  entered: number;
  qualified: number;
  average: number | null;
};

const BRACKET_STAGE_TYPES_SET = new Set([
  "double_elimination",
  "single_elimination",
  "brackets",
  "bracket",
  "knockout",
]);

export const stageIsBracketType = (
  stage: NormalizedEventStage | null | undefined,
): boolean => {
  if (!stage) return false;
  if (BRACKET_STAGE_TYPES_SET.has(stage.stageType?.trim().toLowerCase() ?? ""))
    return true;
  const title = stage.title.trim().toLowerCase();
  if (stage.isFinal && title.includes("final tournament")) return true;
  return false;
};

const stagePlayerKeyOf = (player: NormalizedGroupPlayer): string | null => {
  if (!player?.name || isDynamicPlaceholderPlayer(player)) return null;
  if (player.documentId) return `doc:${player.documentId}`;
  if (player.id !== null) return `id:${player.id}`;
  const nameKey = player.name.trim().toLowerCase();
  return nameKey ? `name:${nameKey}` : null;
};

const finiteStageNumber = (value: number | null | undefined): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const stageFullyPlayed = (stage: NormalizedEventStage): boolean => {
  const groups = buildStageMatchGroups(stage.groups);
  if (groups.length === 0) return false;
  return groups.every(
    (group: StageMatchGroup) =>
      group.matches.length > 0 &&
      group.matches.every((match) => hasPlayedStageMatch(match)),
  );
};

type StagePlayerTotals = {
  country: string | null;
  points: number;
  innings: number;
};

const collectStagePlayerTotals = (
  stage: NormalizedEventStage,
): Map<string, StagePlayerTotals> => {
  const byKey = new Map<string, StagePlayerTotals>();
  buildStageMatchGroups(stage.groups).forEach((group) => {
    group.matches.forEach((match) => {
      [match.top, match.bottom].forEach((entry) => {
        const key = stagePlayerKeyOf(entry.player);
        if (!key) return;
        const existing = byKey.get(key);
        const points = finiteStageNumber(entry.player.points);
        const innings = finiteStageNumber(entry.player.innings);
        if (existing) {
          existing.points += points;
          existing.innings += innings;
          if (!existing.country && entry.player.country) {
            existing.country = entry.player.country;
          }
          return;
        }
        byKey.set(key, {
          country: entry.player.country ?? null,
          points,
          innings,
        });
      });
    });
  });
  return byKey;
};

/**
 * Entered / Qualified / Qual-% / G.AVG per country for a fully played
 * round-robin stage that feeds a next stage.
 * - Entered:   unique players of the stage (from its group matches).
 * - Qualified: of those, how many also appear in the NEXT stage.
 * - Average:   country points / innings (general average, classic team GA).
 * Returns [] when the stage is bracket/final/incomplete or has no data.
 */
export const computeStageCountryStats = (
  stage: NormalizedEventStage | null | undefined,
  nextStage: NormalizedEventStage | null | undefined,
): StageCountryStatRow[] => {
  if (!stage || !nextStage) return [];
  if (stageIsBracketType(stage) || stage.isFinal) return [];
  if (!stageFullyPlayed(stage)) return [];

  const stagePlayers = collectStagePlayerTotals(stage);
  if (stagePlayers.size === 0) return [];

  const nextStageKeys = new Set(
    collectStagePlayerTotals(nextStage).keys(),
  );

  const byCountry = new Map<
    string,
    {
      label: string;
      flagUrl: string | null;
      entered: number;
      qualified: number;
      points: number;
      innings: number;
    }
  >();
  stagePlayers.forEach((totals) => {
    const bucketId = resolveCountryBucketId(totals.country);
    if (!bucketId) return;
    const existing = byCountry.get(bucketId);
    if (existing) {
      existing.entered += 1;
      existing.points += totals.points;
      existing.innings += totals.innings;
      return;
    }
    byCountry.set(bucketId, {
      label:
        getCountryLabel(totals.country) ?? totals.country ?? bucketId,
      flagUrl: getCountryFlagCdnUrl(totals.country, 40),
      entered: 1,
      qualified: 0,
      points: totals.points,
      innings: totals.innings,
    });
  });

  let qualifiedTotal = 0;
  stagePlayers.forEach((_totals, playerKey) => {
    if (!nextStageKeys.has(playerKey)) return;
    const totals = stagePlayers.get(playerKey) ?? null;
    const bucketId = resolveCountryBucketId(totals?.country ?? null);
    if (!bucketId) return;
    const entry = byCountry.get(bucketId);
    if (entry) entry.qualified += 1;
    qualifiedTotal += 1;
  });

  const rows = Array.from(byCountry.entries())
    .map(([id, value]) => ({
      id,
      ...value,
      average: value.innings > 0 ? value.points / value.innings : null,
    }))
    .filter((row) => row.entered > 0)
    .sort(
      (a, b) =>
        b.entered - a.entered ||
        b.qualified - a.qualified ||
        (b.average ?? -1) - (a.average ?? -1) ||
        a.label.localeCompare(b.label),
    );

  if (rows.length === 0 || qualifiedTotal === 0) return [];
  return rows;
};
