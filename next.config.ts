import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    // Keep production image builds from competing with live containers on the
    // small deployment host. This changes build concurrency, not runtime.
    cpus: 1,
  },
  images: {
    qualities: [75, 90],
  },
  outputFileTracingIncludes: {
    "/*": [
      "node_modules/sharp/**/*",
      "node_modules/@img/sharp-libvips-linux-x64/**/*",
      "node_modules/@img/sharp-linux-x64/**/*",
      "src/server/data/disposable-email-domains.txt",
      "src/server/data/disposable-email-domains.manifest.json",
      "src/server/data/disposable-email-allowlist.txt",
    ],
  },
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: {
    root: process.cwd(),
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
