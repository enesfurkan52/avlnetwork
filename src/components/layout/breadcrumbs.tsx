"use client";

import { ChevronRight, House } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface BreadcrumbItem {
  href?: string | undefined;
  label: string;
}

export interface BreadcrumbsProps {
  items?: readonly BreadcrumbItem[] | undefined;
}

const routeLabels: Readonly<Record<string, string>> = {
  dashboard: "Overview",
  "flight-plan": "Flight plan",
  "flight-history": "Flight history",
  statistics: "Statistics",
  profile: "Pilot profile",
  settings: "Settings",
};

function createBreadcrumbs(pathname: string): BreadcrumbItem[] {
  if (pathname === "/dashboard") {
    return [{ label: "Overview" }];
  }

  const segments = pathname.split("/").filter(Boolean);
  const items: BreadcrumbItem[] = [{ href: "/dashboard", label: "Overview" }];

  segments.forEach((segment, index) => {
    if (segment === "dashboard") {
      return;
    }

    const isFlightReference =
      segments[index - 1] === "flight-history" && index === segments.length - 1;
    const label = isFlightReference
      ? "Flight details"
      : (routeLabels[segment] ?? segment.replaceAll("-", " "));
    const href = `/${segments.slice(0, index + 1).join("/")}`;

    items.push(index === segments.length - 1 ? { label } : { href, label });
  });

  return items;
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  const pathname = usePathname();
  const breadcrumbs = items ? [...items] : createBreadcrumbs(pathname);

  return (
    <nav aria-label="Breadcrumb">
      <ol className="text-muted-foreground flex min-w-0 items-center gap-1 text-sm sm:gap-2">
        {breadcrumbs.map((item, index) => {
          const isCurrent = index === breadcrumbs.length - 1;

          return (
            <li
              className="flex min-w-0 items-center gap-1 sm:gap-2"
              key={`${item.label}-${index}`}
            >
              {index > 0 ? (
                <ChevronRight
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                />
              ) : null}
              {item.href && !isCurrent ? (
                <Link
                  aria-label={index === 0 ? item.label : undefined}
                  className="hover:text-foreground focus-visible:ring-ring truncate rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  href={item.href}
                >
                  {index === 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <House aria-hidden="true" className="size-3.5" />
                      <span className="hidden sm:inline">{item.label}</span>
                    </span>
                  ) : (
                    item.label
                  )}
                </Link>
              ) : (
                <span
                  aria-current={isCurrent ? "page" : undefined}
                  className="text-foreground truncate font-medium"
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
