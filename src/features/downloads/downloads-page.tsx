"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  CheckCircle2,
  FlaskConical,
  Laptop,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, type KeyboardEvent } from "react";

import { PageContainer } from "@/components/layout";
import { Reveal } from "@/components/motion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import type { DownloadReleaseDto } from "@/contracts";
import { formatUtcDate } from "@/lib/formatters";
import { queryKeys } from "@/lib/query-keys";
import { services } from "@/services";

const avlxPilotVersion = "1.0.38";
const avlxPilotDownloadUrl = `https://downloads-test.aviation-lounge.com/avlxpilot/velopack/AVLxPilot-Velopack-Setup-${avlxPilotVersion}.exe`;
const platformPreferenceKey = "avl-download-platform";
type DownloadPlatform = "windows" | "linux";

export function DownloadsPage() {
  const t = useTranslations("Downloads");
  const [platform, setPlatform] = useState<DownloadPlatform>("windows");
  const query = useQuery({
    queryFn: () => services.downloads.getCurrentRelease(),
    queryKey: queryKeys.downloads.currentRelease,
  });

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const requested = new URLSearchParams(window.location.search).get(
        "platform",
      );
      const stored = window.localStorage.getItem(platformPreferenceKey);
      const detected = /Linux|X11/i.test(
        `${window.navigator.platform} ${window.navigator.userAgent}`,
      )
        ? "linux"
        : "windows";
      setPlatform(
        requested === "linux" || requested === "windows"
          ? requested
          : stored === "linux" || stored === "windows"
            ? stored
            : detected,
      );
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  function selectPlatform(next: DownloadPlatform) {
    setPlatform(next);
    window.localStorage.setItem(platformPreferenceKey, next);
    const url = new URL(window.location.href);
    url.searchParams.set("platform", next);
    window.history.replaceState(null, "", url);
  }

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = platform === "windows" ? "linux" : "windows";
    selectPlatform(next);
    document.getElementById(`download-tab-${next}`)?.focus();
  }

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
      <div
        aria-label={t("platformChooser")}
        className="border-border bg-muted/30 grid w-full max-w-md grid-cols-2 rounded-xl border p-1"
        onKeyDown={navigateTabs}
        role="tablist"
      >
        {(["windows", "linux"] as const).map((value) => (
          <button
            aria-controls={`download-panel-${value}`}
            aria-selected={platform === value}
            className="aria-selected:bg-background aria-selected:text-foreground text-muted-foreground rounded-lg px-5 py-3 text-sm font-semibold transition aria-selected:shadow-sm"
            id={`download-tab-${value}`}
            key={value}
            onClick={() => selectPlatform(value)}
            role="tab"
            tabIndex={platform === value ? 0 : -1}
            type="button"
          >
            {value === "windows" ? "Windows" : "Linux"}
          </button>
        ))}
      </div>

      {platform === "windows" ? (
        <section
          aria-labelledby="download-tab-windows"
          className="space-y-10"
          id="download-panel-windows"
          role="tabpanel"
        >
          <WindowsDownloads policy={policy} release={release} />
        </section>
      ) : (
        <section
          aria-labelledby="download-tab-linux"
          className="space-y-10"
          id="download-panel-linux"
          role="tabpanel"
        >
          <LinuxDownloads release={release} />
        </section>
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

function WindowsDownloads({
  policy,
  release,
}: {
  policy: { minimumVersion: string };
  release: DownloadReleaseDto | null;
}) {
  const t = useTranslations("Downloads");
  return (
    <>
      <Reveal>
        <Card className="border-primary/25">
          <CardContent className="grid gap-8 p-7 lg:grid-cols-[1fr_auto]">
            <div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="info">
                  {t("publicTest", { version: avlxPilotVersion })}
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
                <a href={avlxPilotDownloadUrl} rel="noopener noreferrer">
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
                  <div className="flex gap-2">
                    <Badge variant="info">
                      {release.distribution === "publicTest"
                        ? t("publicTest", { version: release.version })
                        : t("stable", { version: release.version })}
                    </Badge>
                    <Badge variant="outline">Windows x64</Badge>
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
          <ReleaseDetails release={release} />
        </>
      )}
    </>
  );
}

function LinuxDownloads({ release }: { release: DownloadReleaseDto | null }) {
  const t = useTranslations("Downloads");
  const artifacts =
    release?.artifacts.filter((artifact) => artifact.platform === "linux") ??
    [];
  const appImage = artifacts.find(
    (artifact) => artifact.packageType === "appImage",
  );
  if (!release || !appImage)
    return (
      <Alert variant="info">
        <Laptop aria-hidden="true" />
        <AlertTitle>{t("linuxReleaseStatus")}</AlertTitle>
        <AlertDescription>{t("linuxNotPublished")}</AlertDescription>
      </Alert>
    );

  const commands = [
    {
      name: "APT · Ubuntu / Debian",
      command:
        "curl -fsSL https://downloads.aviation-lounge.com/keys/avlpilot-linux.gpg | sudo tee /usr/share/keyrings/avlpilot-linux.gpg >/dev/null\n" +
        'echo "deb [signed-by=/usr/share/keyrings/avlpilot-linux.gpg] https://downloads.aviation-lounge.com/avlpilot/linux/apt stable main" | sudo tee /etc/apt/sources.list.d/avlpilot.list\n' +
        "sudo apt update && sudo apt install avlpilot",
    },
    {
      name: "DNF · Fedora",
      command:
        "sudo dnf config-manager addrepo --from-repofile=https://downloads.aviation-lounge.com/avlpilot/linux/rpm/avlpilot.repo\n" +
        "sudo dnf install avlpilot",
    },
    {
      name: "Pacman · Arch",
      command:
        "sudo curl -fsSL https://downloads.aviation-lounge.com/avlpilot/linux/pacman/avlpilot.conf -o /etc/pacman.d/avlpilot.conf\n" +
        'printf "\\nInclude = /etc/pacman.d/avlpilot.conf\\n" | sudo tee -a /etc/pacman.conf\n' +
        "sudo pacman -Syu avlpilot",
    },
    { name: "AUR · Yay", command: "yay -S avlpilot-bin" },
  ];

  return (
    <>
      <Reveal>
        <Card className="border-primary/25">
          <CardContent className="grid gap-8 p-7 lg:grid-cols-[1fr_auto]">
            <div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="info">
                  {t("stable", { version: release.version })}
                </Badge>
                <Badge variant="outline">Linux x86_64</Badge>
                <Badge variant="outline">AppImage</Badge>
              </div>
              <h2 className="mt-6 text-3xl font-semibold tracking-tight">
                AVLpilot
              </h2>
              <p className="text-muted-foreground mt-4 leading-7">
                {t("linuxDescription")}
              </p>
            </div>
            <div className="self-center">
              <Button asChild size="lg">
                <a href={appImage.url} rel="noopener noreferrer">
                  <ArrowDownToLine aria-hidden="true" />
                  {t("downloadAppImage")}
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      </Reveal>
      <section aria-labelledby="linux-install-title">
        <h2 className="text-2xl font-semibold" id="linux-install-title">
          {t("linuxInstallMethods")}
        </h2>
        <p className="text-muted-foreground mt-2">{t("linuxInstallHelp")}</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {commands.map((item) => (
            <Card key={item.name}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Terminal className="size-4" aria-hidden="true" />
                  {item.name}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="bg-muted overflow-x-auto rounded-lg p-4 text-xs leading-6">
                  <code>{item.command}</code>
                </pre>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      <ReleaseDetails release={release} />
    </>
  );
}

function ReleaseDetails({ release }: { release: DownloadReleaseDto }) {
  const t = useTranslations("Downloads");
  return (
    <>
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
  );
}
