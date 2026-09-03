"use client";

import { useTranslations } from "next-intl";

export function SkipLink() {
  const t = useTranslations("Common");
  return (
    <a
      className="bg-primary text-primary-foreground focus-visible:ring-ring focus-visible:ring-offset-background fixed top-3 left-3 z-[100] -translate-y-24 rounded-lg px-4 py-3 text-sm font-semibold shadow-lg transition-transform focus:translate-y-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      href="#main-content"
    >
      {t("skipToContent")}
    </a>
  );
}
