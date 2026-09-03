export const locales = ["en", "tr"] as const;
export type AppLocale = (typeof locales)[number];

export const defaultLocale: AppLocale = "en";

export function isAppLocale(
  value: string | null | undefined,
): value is AppLocale {
  return locales.includes(value as AppLocale);
}

export function stripLocalePrefix(pathname: string) {
  if (pathname === "/tr") return "/";
  return pathname.startsWith("/tr/") ? pathname.slice(3) || "/" : pathname;
}

export function localizePath(pathname: string, locale: AppLocale) {
  const normalized = stripLocalePrefix(pathname);
  if (locale === "en") return normalized;
  return normalized === "/" ? "/tr" : `/tr${normalized}`;
}
