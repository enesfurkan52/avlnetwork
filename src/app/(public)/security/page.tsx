import type { Metadata } from "next";

import { PageContainer } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Security",
  description:
    "A factual overview of AVL Network account, session, API, database, and transport protections.",
  alternates: { canonical: "/security" },
};
const controls = [
  [
    "Credentials",
    "Passwords are hashed with Argon2id. Password values are never stored in plaintext or written to audit metadata.",
  ],
  [
    "Sessions",
    "Short-lived signed access tokens are paired with database-backed sessions and rotated opaque refresh tokens. Refresh-token reuse revokes the session.",
  ],
  [
    "Authorization",
    "Sensitive API requests verify the active session against PostgreSQL. Administrator routes also re-check the current database role on every request.",
  ],
  [
    "API safeguards",
    "Mutations require the expected origin, validate bounded JSON with Zod, use database rate limits, and return RFC 7807 problem responses.",
  ],
  [
    "Infrastructure",
    "Caddy terminates HTTPS and WSS. PostgreSQL and Redis have no published host ports and communicate only on the internal container network.",
  ],
  [
    "Audit and privacy",
    "Security and administrative events are audited. Support message text and requester email are deliberately excluded from audit metadata.",
  ],
] as const;
export default function SecurityPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Security"
        title="Protection close to the data"
        description="The controls below describe implemented behavior without certification, availability, or delivery claims."
      />
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {controls.map(([title, body]) => (
          <Card key={title}>
            <CardContent className="p-6">
              <h2 className="text-xl font-semibold">{title}</h2>
              <p className="text-muted-foreground mt-3 text-sm leading-7">
                {body}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </PageContainer>
  );
}
