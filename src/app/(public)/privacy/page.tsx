import type { Metadata } from "next";
import { getLocale } from "next-intl/server";

import {
  getLegalLocale,
  LegalDocument,
  legalDocuments,
} from "@/features/legal";

export async function generateMetadata(): Promise<Metadata> {
  const locale = getLegalLocale(await getLocale());
  const document = legalDocuments[locale].privacy;
  return {
    title: document.title,
    description: document.description,
    alternates: {
      canonical: locale === "tr" ? "/tr/privacy" : "/privacy",
      languages: { en: "/privacy", tr: "/tr/privacy" },
    },
  };
}

export default async function PrivacyPage() {
  const locale = getLegalLocale(await getLocale());
  return <LegalDocument document={legalDocuments[locale].privacy} />;
}
