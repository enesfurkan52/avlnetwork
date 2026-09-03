import type { Metadata } from "next";
import { getLocale } from "next-intl/server";

import {
  getLegalLocale,
  LegalDocument,
  legalDocuments,
} from "@/features/legal";

export async function generateMetadata(): Promise<Metadata> {
  const locale = getLegalLocale(await getLocale());
  const document = legalDocuments[locale].terms;
  return {
    title: document.title,
    description: document.description,
    alternates: {
      canonical: locale === "tr" ? "/tr/terms" : "/terms",
      languages: { en: "/terms", tr: "/tr/terms" },
    },
  };
}

export default async function TermsPage() {
  const locale = getLegalLocale(await getLocale());
  return <LegalDocument document={legalDocuments[locale].terms} />;
}
