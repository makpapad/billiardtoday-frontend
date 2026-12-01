"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PageLanguage } from "@/lib/pageLanguage";
import { PAGE_UI_LABELS } from "@/lib/pageLanguage";

/**
 * Γλώσσα σελίδας διαθέσιμη στα client components.
 *
 * ΓΙΑΤΙ PROVIDER ΚΑΙ ΟΧΙ PROP ΠΑΝΤΟΥ: οι ετικέτες της διεπαφής (Πρόγραμμα/Κατάταξη/
 * Συμμετέχοντες) βρίσκονται βαθιά μέσα σε client components (HeroMenuButton,
 * TournamentDetailPage). Πέρασμα prop σε κάθε επίπεδο θα άγγιζε δεκάδες αρχεία·
 * ένα context δίνει τη γλώσσα παντού με μία αλλαγή στο root layout.
 *
 * Η προεπιλογή είναι `en`, ώστε κάθε σελίδα που δεν ορίζει γλώσσα να μη σπάσει.
 */

const PageLanguageContext = createContext<PageLanguage>("en");

export const PageLanguageProvider = ({
  language,
  children,
}: {
  language: PageLanguage;
  children: ReactNode;
}) => <PageLanguageContext.Provider value={language}>{children}</PageLanguageContext.Provider>;

export const usePageLanguage = (): PageLanguage => useContext(PageLanguageContext);

/** Ετικέτες διεπαφής στη γλώσσα της σελίδας. */
export const usePageLabels = () => PAGE_UI_LABELS[usePageLanguage()];
