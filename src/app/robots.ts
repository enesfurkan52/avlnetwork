import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/admin/",
        "/dashboard",
        "/flight-plan",
        "/flight-history",
        "/statistics",
        "/profile",
        "/settings",
        "/sign-in",
        "/register",
        "/forgot-password",
        "/forgot-pilot-id",
        "/reset-password",
        "/verify-email",
      ],
    },
    sitemap: "https://aviation-lounge.com/sitemap.xml",
  };
}
