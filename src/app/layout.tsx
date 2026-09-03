import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";

import { AppProviders } from "@/components/providers";

import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations("Metadata");
  return {
    metadataBase: new URL("https://aviation-lounge.com"),
    applicationName: "AVL Network",
    title: {
      default: t("title"),
      template: "%s | AVL Network",
    },
    description: t("description"),
    keywords: [
      "flight simulation",
      "pilot network",
      "flight planning",
      "MSFS 2024",
      "MSFS 2020",
      "X-Plane 12",
      "X-Plane 11",
    ],
    authors: [{ name: "AVL Network" }],
    creator: "AVL Network",
    manifest: "/manifest.webmanifest",
    robots: { follow: true, index: true },
    alternates: {
      canonical: locale === "tr" ? "/tr" : "/",
      languages: { en: "/", tr: "/tr" },
    },
    openGraph: {
      type: "website",
      url: locale === "tr" ? "/tr" : "/",
      siteName: "AVL Network",
      title: t("socialTitle"),
      description: t("socialDescription"),
      images: ["/opengraph-image"],
    },
    twitter: {
      card: "summary_large_image",
      title: t("socialTitle"),
      description: t("socialDescription"),
      images: ["/opengraph-image"],
    },
  };
}

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#070b11",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html data-scroll-behavior="smooth" lang={locale}>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  name: "AVL Network",
                  url: "https://aviation-lounge.com",
                },
                {
                  "@type": "SoftwareApplication",
                  name: "AVLpilot",
                  applicationCategory: "GameApplication",
                  operatingSystem: "Windows",
                  url: "https://aviation-lounge.com/downloads",
                },
              ],
            }).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />
        <noscript>
          <style>{`[data-reveal="true"] { opacity: 1 !important; transform: none !important; }`}</style>
        </noscript>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
