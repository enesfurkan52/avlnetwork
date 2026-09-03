import { headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { defaultLocale, isAppLocale } from "./config";

export default getRequestConfig(async () => {
  const requestHeaders = await headers();
  const requestedLocale = requestHeaders.get("x-avl-locale");
  const locale = isAppLocale(requestedLocale) ? requestedLocale : defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
