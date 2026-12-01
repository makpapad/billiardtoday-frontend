"use client";

import { useEffect } from "react";
import { usePageLanguage } from "@/contexts/PageLanguageContext";

/**
 * Συγχρονίζει το `<html lang="">` με τη γλώσσα της σελίδας.
 *
 * ΓΙΑΤΙ CLIENT ΚΑΙ ΟΧΙ SERVER: το `<html>` ζει στο root layout, που δεν ξέρει σε ποια
 * σελίδα βρίσκεται (δεν παίρνει params). Η Next δεν επιτρέπει αλλαγή του `lang` από
 * nested layout. Άρα το root layout δηλώνει `en` και αυτό το component το διορθώνει
 * μόλις φορτώσει η σελίδα.
 *
 * ΤΙ ΒΛΕΠΕΙ Ο CRAWLER: η Google εκτελεί JavaScript, άρα βλέπει τη διορθωμένη τιμή.
 * Για σιγουριά, η ίδια πληροφορία υπάρχει και σε server-rendered σημεία που ΔΕΝ
 * χρειάζονται JS: `og:locale`, `inLanguage` στο JSON-LD και `hreflang` στο head.
 * Αυτά τα βάζει το `buildPageLanguageMetadata()`.
 */
export function HtmlLangSync() {
  const language = usePageLanguage();

  useEffect(() => {
    const root = document.documentElement;
    if (root.getAttribute("lang") !== language) {
      root.setAttribute("lang", language);
    }
  }, [language]);

  return null;
}
