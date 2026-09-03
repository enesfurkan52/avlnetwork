import { ArrowUpRight, RadioTower } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Brand } from "@/components/brand";
import { Reveal, RevealGroup } from "@/components/motion";

import { PublicFooterPilotLinks } from "./public-footer-pilot-links";

const footerLinks = [
  {
    heading: "Network",
    headingKey: "network",
    links: [
      { href: "/rules", label: "Network rules", labelKey: "networkRules" },
      {
        href: "/announcements",
        label: "Announcements",
        labelKey: "announcements",
      },
      { href: "/downloads", label: "AVLpilot & AVLxPilot", labelKey: null },
    ],
  },
  {
    heading: "Resources",
    headingKey: "resources",
    links: [
      { href: "/docs", label: "Documentation", labelKey: "documentation" },
      { href: "/security", label: "Security", labelKey: "security" },
      { href: "/support", label: "Support", labelKey: "support" },
    ],
  },
  {
    heading: "Legal",
    headingKey: "legal",
    links: [
      {
        href: "/privacy",
        label: "Privacy policy",
        labelKey: "privacyPolicy",
      },
      {
        href: "/terms",
        label: "Terms of use",
        labelKey: "termsOfUse",
      },
    ],
  },
] as const;

export async function PublicFooter() {
  const t = await getTranslations("Footer");
  return (
    <footer className="border-border bg-card/40 border-t">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <RevealGroup className="grid gap-10 md:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(8rem,0.55fr))]">
          <div className="max-w-md md:col-span-2 lg:col-span-1">
            <Link
              aria-label="AVL Network home"
              className="focus-visible:ring-ring inline-flex rounded-md focus-visible:ring-2 focus-visible:outline-none"
              href="/"
            >
              <Brand href={null} />
            </Link>
            <p className="text-muted-foreground mt-5 text-sm leading-6">
              {t("summary")}
            </p>
            <div className="border-border bg-background text-muted-foreground mt-6 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs">
              <RadioTower
                aria-hidden="true"
                className="size-3.5 text-emerald-400"
              />
              {t("liveServices")}
            </div>
          </div>

          {footerLinks.map((group) => (
            <div key={group.heading}>
              <h2 className="text-foreground text-sm font-semibold">
                {t(group.headingKey as never)}
              </h2>
              <ul className="mt-4 space-y-3">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      className="group text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1 text-sm transition-colors focus-visible:rounded-sm focus-visible:ring-2 focus-visible:outline-none"
                      href={link.href}
                    >
                      {link.labelKey ? t(link.labelKey as never) : link.label}
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <PublicFooterPilotLinks />
        </RevealGroup>

        <Reveal delay={0.12}>
          <div className="border-border text-muted-foreground mt-12 flex flex-col gap-3 border-t pt-6 text-xs sm:flex-row sm:items-center sm:justify-between">
            <p>{t("rights", { year: new Date().getUTCFullYear() })}</p>
            <div className="flex flex-col gap-1 text-right">
              <p>{t("units")}</p>
              <a
                className="hover:text-foreground transition-colors"
                href="https://db-ip.com"
                rel="noreferrer"
                target="_blank"
              >
                {t("geoAttribution")}
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </footer>
  );
}
