/**
 * Γλώσσα σελίδας για σωστή σήμανση SEO.
 *
 * ΓΙΑΤΙ: το root layout δηλώνει `<html lang="en">` σε ΟΛΕΣ τις σελίδες, ακόμη και στα
 * ελληνικά άρθρα/τουρνουά. Η Google τότε βλέπει ελληνικό κείμενο με σήμανση «αγγλικά»
 * — χειρότερο από καθόλου σήμανση, γιατί το ελληνικό κείμενο χάνεται από τις ελληνικές
 * αναζητήσεις και το αγγλικό κοινό το βλέπει λάθος.
 *
 * ΓΙΑΤΙ ΔΕΝ ΔΙΑΒΑΖΕΤΑΙ ΑΠΟ ΤΟ CMS: δεν υπάρχει πεδίο γλώσσας στο Strapi (ούτε στα
 * tournaments ούτε στα pages) και το i18n plugin έχει μόνο `en`. Η ανίχνευση γίνεται
 * από το ίδιο το κείμενο, ώστε να δουλέψει ΧΩΡΙΣ αλλαγή schema/restart του CMS.
 *
 * ΠΡΟΣΟΧΗ: η ανίχνευση είναι συντηρητική. Χρειάζεται ≥30% ελληνικών γραμμάτων σε
 * επαρκές δείγμα — αλλιώς επιστρέφει `en`. Ένα ελληνικό επώνυμο μέσα σε αγγλικό
 * άρθρο ΔΕΝ κάνει τη σελίδα ελληνική.
 */

export type PageLanguage = "el" | "en";

const GREEK_CHAR = /[\u0370-\u03FF\u1F00-\u1FFF]/;
const GREEK_GLOBAL = /[\u0370-\u03FF\u1F00-\u1FFF]/g;
/** Ελληνικά γράμματα που ΔΕΝ υπάρχουν στα λατινικά — φίλτρο για false positives. */
const MIN_SAMPLE_LETTERS = 12;
const GREEK_RATIO_THRESHOLD = 0.3;

/**
 * Λόγος ελληνικών γραμμάτων προς όλα τα γράμματα (0..1).
 *
 * ΓΙΑΤΙ 12 ΚΑΙ ΟΧΙ 40: ο τίτλος ενός ελληνικού τουρνουά («Master League - 1ο
 * Τουρνουά 2026-2027») έχει ~15 γράμματα, από τα οποία τα μισά είναι λατινικά
 * (το brand «Master League»). Με κατώφλι 40 το δείγμα απορριπτόταν και η σελίδα
 * δηλωνόταν αγγλικά. Με 12 περνάει ο τίτλος, και το 30% ελληνικών γραμμάτων
 * κρατάει έξω τα αγγλικά άρθρα που απλώς αναφέρουν ένα ελληνικό επώνυμο.
 */
export const greekLetterRatio = (text: string | null | undefined): number => {
  const value = String(text || "");
  if (!value) return 0;
  const letters = value.match(/[\p{L}]/gu) || [];
  if (letters.length === 0) return 0;
  const greek = value.match(GREEK_GLOBAL) || [];
  return greek.length / letters.length;
};

/**
 * Επιστρέφει `el` μόνο όταν το δείγμα είναι αρκετά μεγάλο ΚΑΙ αρκετά ελληνικό.
 * Το δείγμα πρέπει να είναι το ΟΡΑΤΟ κείμενο (τίτλος + σώμα), όχι slug/URL.
 */
export const detectLanguage = (...samples: Array<string | null | undefined>): PageLanguage => {
  const text = samples.filter(Boolean).join(" ");
  if (!text) return "en";
  const letters = text.match(/[\p{L}]/gu) || [];
  if (letters.length < MIN_SAMPLE_LETTERS) return "en";
  return greekLetterRatio(text) >= GREEK_RATIO_THRESHOLD ? "el" : "en";
};

/** `en` → `en_US`, `el` → `el_GR`. Χρησιμοποιείται στο `openGraph.locale`. */
export const toOpenGraphLocale = (language: PageLanguage): string =>
  language === "el" ? "el_GR" : "en_US";

/** Κωδικός για το `<html lang="">`. */
export const toHtmlLang = (language: PageLanguage): string => (language === "el" ? "el" : "en");

/** BCP-47 για JSON-LD `inLanguage`. */
export const toSchemaLanguage = (language: PageLanguage): string =>
  language === "el" ? "el-GR" : "en";

/**
 * Τα κείμενα της διεπαφής που εμφανίζονται σε ελληνικές σελίδες τουρνουά.
 * Δεν μεταφράζεται όλο το site — μόνο ό,τι βλέπει ο επισκέπτης σε ελληνικό τουρνουά.
 */
export const PAGE_UI_LABELS = {
  en: {
    timetable: "Time table",
    standings: "Final standings",
    participants: "Participants",
    gallery: "Photo gallery",
    info: "Info",
    tournament: "Tournament",
    matches: "Matches",
    ranking: "Ranking",
  },
  el: {
    timetable: "Πρόγραμμα",
    standings: "Κατάταξη",
    participants: "Συμμετέχοντες",
    gallery: "Φωτογραφίες",
    info: "Πληροφορίες",
    tournament: "Τουρνουά",
    matches: "Αγώνες",
    ranking: "Κατάταξη",
  },
} as const;
