"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  CheckCircle2,
  FlaskConical,
  Laptop,
  ShieldCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { PageContainer } from "@/components/layout";
import { Reveal } from "@/components/motion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { formatUtcDate } from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

export function DownloadsPage() {
  const t = useTranslations("Downloads");
  const query = useQuery({
    queryFn: () => services.downloads.getCurrentRelease(),
    queryKey: queryKeys.downloads.currentRelease,
  });
  if (query.isPending)
    return (
      <PageContainer>
        <PageSkeleton />
      </PageContainer>
    );
  if (query.isError)
    return (
      <PageContainer>
        <ErrorState
          title={t("loadErrorTitle")}
          description={t("loadErrorDescription")}
          onRetry={() => void query.refetch()}
        />
      </PageContainer>
    );
  const { policy, release } = query.data;
  return (
    <PageContainer className="space-y-10">
      <PageHeader
        eyebrow={t("eyebrow")}
        title="AVLpilot & AVLxPilot"
        description={t("description")}
      />
      <Reveal>
        <Card className="border-primary/25">
          <CardContent className="grid gap-8 p-7 lg:grid-cols-[1fr_auto]">
            <div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="info">
                  {t("publicTest", { version: "1.0.22" })}
                </Badge>
                <Badge variant="outline">Windows x64</Badge>
                <Badge variant="outline">X-Plane 11 / 12</Badge>
              </div>
              <h2 className="mt-6 text-3xl font-semibold tracking-tight">
                AVLxPilot
              </h2>
              <p className="text-muted-foreground mt-4 leading-7">
                {t("xplaneDescription")}
              </p>
            </div>
            <div className="self-center">
              <Button asChild size="lg">
                <a
                  href="https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-1.0.22.exe"
                  rel="noopener noreferrer"
                >
                  <ArrowDownToLine aria-hidden="true" />
                  {t("downloadXplane")}
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      </Reveal>
      {!release ? (
        <Alert variant="info">
          <Laptop aria-hidden="true" />
          <AlertTitle>{t("releaseStatus")}</AlertTitle>
          <AlertDescription>{t("notPublished")}</AlertDescription>
        </Alert>
      ) : (
        <>
          <Reveal>
            <Card className="border-primary/25">
              <CardContent className="grid gap-8 p-7 lg:grid-cols-[1fr_auto]">
                <div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="info">
                      {release.distribution === "publicTest"
                        ? t("publicTest", { version: release.version })
                        : t("stable", { version: release.version })}
                    </Badge>
                    <Badge variant="outline">Windows x64</Badge>
                    <Badge variant="outline">MSFS 2020 / 2024</Badge>
                  </div>
                  <h2 className="mt-6 text-3xl font-semibold tracking-tight">
                    {t("connectTitle")}
                  </h2>
                  <p className="text-muted-foreground mt-4 leading-7">
                    {t("published", {
                      date: formatUtcDate(release.publishedAtUtc),
                      version: policy.minimumVersion,
                    })}
                  </p>
                </div>
                <div className="self-center">
                  {release.downloadUrl ? (
                    <Button asChild size="lg">
                      <a href={release.downloadUrl} rel="noopener noreferrer">
                        <ArrowDownToLine aria-hidden="true" />
                        {t("download")}
                      </a>
                    </Button>
                  ) : (
                    <p className="text-muted-foreground max-w-xs text-sm">
                      {t("notPublished")}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </Reveal>
          {release.distribution === "publicTest" ? (
            <Alert variant="warning">
              <FlaskConical aria-hidden="true" />
              <AlertTitle>{t("publicTestTitle")}</AlertTitle>
              <AlertDescription>{t("publicTestWarning")}</AlertDescription>
            </Alert>
          ) : null}
          {release.changelog.length ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("changes")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {release.changelog.map((item) => (
                    <li
                      className="text-muted-foreground flex gap-3 text-sm"
                      key={item}
                    >
                      <CheckCircle2
                        className="text-success size-4"
                        aria-hidden="true"
                      />
                      {item}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
          {release.requirements.length ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("requirements")}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                {release.requirements.map((item) => (
                  <div
                    className="border-border rounded-lg border p-4"
                    key={item.label}
                  >
                    <p className="font-semibold">{item.label}</p>
                    <p className="text-muted-foreground mt-2 text-sm">
                      {t("minimum", { value: item.minimum })}
                    </p>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {t("recommended", { value: item.recommended })}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
      <section className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="p-6">
            <Laptop className="text-primary size-6" aria-hidden="true" />
            <h2 className="mt-5 font-semibold">{t("supported")}</h2>
            <p className="text-muted-foreground mt-3 text-sm leading-6">
              {t("supportedDescription")}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <ShieldCheck className="text-primary size-6" aria-hidden="true" />
            <h2 className="mt-5 font-semibold">{t("policy")}</h2>
            <p className="text-muted-foreground mt-3 text-sm leading-6">
              {t("policyDescription", {
                latest: policy.latestVersion,
                minimum: policy.minimumVersion,
              })}
            </p>
          </CardContent>
        </Card>
      </section>
    </PageContainer>
  );
}
