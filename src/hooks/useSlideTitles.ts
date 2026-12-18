"use client";

import { useEffect, useState } from "react";
import { getPageTitles, type PDFDocumentProxy } from "@/lib/pdf";

/**
 * Heading for each slide: the presenter's own title if set, else the first
 * line of text on the slide, else "" (callers show "슬라이드 N").
 * `ready` turns true once the PDF's own titles have been read (or failed),
 * so the editor can wait for them instead of flashing "슬라이드 N".
 */
export function useSlideTitles(
  doc: PDFDocumentProxy | null,
  custom: string[] | undefined,
): { titles: string[]; ready: boolean } {
  const [fromPdf, setFromPdf] = useState<{ doc: PDFDocumentProxy; titles: string[] } | null>(null);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    getPageTitles(doc)
      .then((t) => {
        if (!cancelled) setFromPdf({ doc, titles: t });
      })
      .catch(() => {
        if (!cancelled) setFromPdf({ doc, titles: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const pdfTitles = fromPdf && fromPdf.doc === doc ? fromPdf.titles : [];
  const count = Math.max(pdfTitles.length, custom?.length ?? 0);
  return {
    titles: Array.from({ length: count }, (_, i) => custom?.[i] || pdfTitles[i] || ""),
    ready: !!doc && fromPdf?.doc === doc,
  };
}

export const slideLabel = (titles: string[], index: number) => titles[index] || `슬라이드 ${index + 1}`;
