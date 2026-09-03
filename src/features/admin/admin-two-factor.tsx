"use client";

import {
  Check,
  Clipboard,
  KeyRound,
  LoaderCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from "lucide-react";
import Image from "next/image";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type AdminTwoFactorChallenge = {
  flowId: string;
  factorLabel: string;
  recoveryCodesRemaining: number;
  expiresInSeconds: number;
};

export type AdminTwoFactorPromptOptions = {
  title: string;
  description: string;
  factorLabel?: string;
  recoveryCodesRemaining?: number;
};

type PendingPrompt = AdminTwoFactorPromptOptions & {
  resolve: (code: string) => void;
  reject: (error: Error) => void;
};

export function useAdminTwoFactorPrompt() {
  const [pending, setPending] = useState<PendingPrompt | null>(null);
  const [code, setCode] = useState("");
  const pendingRef = useRef<PendingPrompt | null>(null);

  const requestCode = useCallback((options: AdminTwoFactorPromptOptions) => {
    return new Promise<string>((resolve, reject) => {
      const request = { ...options, resolve, reject };
      pendingRef.current?.reject(
        new Error("The previous two-factor request was replaced."),
      );
      pendingRef.current = request;
      setCode("");
      setPending(request);
    });
  }, []);

  function close() {
    pendingRef.current?.reject(new Error("Two-factor verification canceled."));
    pendingRef.current = null;
    setPending(null);
    setCode("");
  }

  function submit() {
    const value = code.trim();
    if (value.length < 6) return;
    const request = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    setCode("");
    request?.resolve(value);
  }

  const prompt = (
    <Dialog
      onOpenChange={(open) => {
        if (!open && pendingRef.current) close();
      }}
      open={Boolean(pending)}
    >
      <DialogContent className="admin-shell border-white/10 bg-[#080808] sm:max-w-md">
        <DialogHeader>
          <div className="mb-2 flex size-11 items-center justify-center rounded-2xl border border-sky-400/20 bg-sky-400/10 text-sky-300">
            <ShieldCheck aria-hidden className="size-5" />
          </div>
          <DialogTitle>{pending?.title}</DialogTitle>
          <DialogDescription>{pending?.description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          {pending?.factorLabel ? (
            <p className="text-xs text-zinc-500">
              Authenticator: {pending.factorLabel}
            </p>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="admin-two-factor-code">
              Authenticator or recovery code
            </Label>
            <Input
              autoComplete="one-time-code"
              autoFocus
              className="h-12 font-mono text-lg tracking-[.18em]"
              id="admin-two-factor-code"
              inputMode="text"
              maxLength={32}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
              placeholder="123 456 or XXXX-XXXX-XXXX"
              value={code}
            />
          </div>
          {pending?.recoveryCodesRemaining !== undefined ? (
            <p className="text-[11px] text-zinc-600">
              {pending.recoveryCodesRemaining} unused recovery codes remain.
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button onClick={close} variant="outline">
            Cancel
          </Button>
          <Button disabled={code.trim().length < 6} onClick={submit}>
            Verify and continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { requestCode, prompt };
}

type TwoFactorStatus = {
  enabled: boolean;
  label: string | null;
  enabledAt: string | Date | null;
  lastUsedAt: string | Date | null;
  recoveryCodesRemaining: number;
};

type Enrollment = {
  flowId: string;
  issuer: string;
  accountLabel: string;
  manualKey: string;
  qrCodeDataUrl: string;
  expiresInSeconds: number;
};

async function requestJson<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = (await response.json().catch(() => null)) as
    T | { detail?: string } | null;
  if (!response.ok) {
    throw new Error(
      result &&
        typeof result === "object" &&
        "detail" in result &&
        typeof result.detail === "string"
        ? result.detail
        : "The two-factor request failed.",
    );
  }
  return result as T;
}

export function AdminTwoFactorSettings({
  initialStatus,
}: {
  initialStatus: TwoFactorStatus;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [label, setLabel] = useState("Primary authenticator");
  const [password, setPassword] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { prompt, requestCode } = useAdminTwoFactorPrompt();

  async function refreshStatus() {
    setStatus(
      await requestJson<TwoFactorStatus>("/api/v1/admin/two-factor/status"),
    );
  }

  async function beginEnrollment() {
    setBusy(true);
    try {
      const result = await requestJson<Enrollment>(
        "/api/v1/admin/two-factor/enrollment/start",
        { label, password },
      );
      setEnrollment(result);
      setSetupCode("");
      setPassword("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Setup could not start.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function completeEnrollment() {
    if (!enrollment) return;
    setBusy(true);
    try {
      const result = await requestJson<{ recoveryCodes: string[] }>(
        "/api/v1/admin/two-factor/enrollment/complete",
        { flowId: enrollment.flowId, code: setupCode },
      );
      setEnrollment(null);
      setSetupCode("");
      setRecoveryCodes(result.recoveryCodes);
      await refreshStatus();
      toast.success("Authenticator-app two-factor authentication is enabled.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The code was rejected.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function regenerateRecoveryCodes() {
    try {
      const code = await requestCode({
        title: "Generate new recovery codes",
        description:
          "Existing recovery codes will be revoked immediately after verification.",
        ...(status.label ? { factorLabel: status.label } : {}),
        recoveryCodesRemaining: status.recoveryCodesRemaining,
      });
      setBusy(true);
      const result = await requestJson<{ recoveryCodes: string[] }>(
        "/api/v1/admin/two-factor/recovery-codes",
        { code },
      );
      setRecoveryCodes(result.recoveryCodes);
      await refreshStatus();
      toast.success("New recovery codes generated.");
    } catch (error) {
      if (error instanceof Error && error.message.includes("canceled")) return;
      toast.error(
        error instanceof Error ? error.message : "Codes could not be rotated.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function disableTwoFactor() {
    try {
      const code = await requestCode({
        title: "Disable administrator 2FA",
        description:
          "Protected admin actions will remain blocked until a new authenticator is enrolled.",
        ...(status.label ? { factorLabel: status.label } : {}),
        recoveryCodesRemaining: status.recoveryCodesRemaining,
      });
      setBusy(true);
      await requestJson("/api/v1/admin/two-factor/disable", { code });
      setRecoveryCodes(null);
      await refreshStatus();
      toast.success("Administrator two-factor authentication disabled.");
    } catch (error) {
      if (error instanceof Error && error.message.includes("canceled")) return;
      toast.error(
        error instanceof Error ? error.message : "2FA could not be disabled.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(message);
    } catch {
      toast.error("Clipboard access was denied. Copy the value manually.");
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {prompt}
      <header>
        <p className="text-[10px] font-semibold tracking-[.18em] text-sky-300 uppercase">
          Administrator security
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-.045em] text-zinc-50">
          Two-factor authentication
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-500">
          Use Google Authenticator, Microsoft Authenticator or another TOTP app.
          Scan the QR code or enter the setup key manually. Protected actions
          accept a current six-digit token or one unused recovery code.
        </p>
      </header>

      <section className="admin-panel rounded-2xl border border-white/8 bg-[#090909] p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="flex size-11 items-center justify-center rounded-2xl border border-sky-400/20 bg-sky-400/10 text-sky-300">
              {status.enabled ? (
                <ShieldCheck aria-hidden className="size-5" />
              ) : (
                <ShieldOff aria-hidden className="size-5" />
              )}
            </span>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                {status.enabled ? "Authenticator enabled" : "Setup required"}
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                {status.enabled
                  ? `${status.label} · ${status.recoveryCodesRemaining} recovery codes remaining`
                  : "High-impact admin actions are blocked until setup is complete."}
              </p>
              {status.lastUsedAt ? (
                <p className="mt-2 text-xs text-zinc-700">
                  Last verified {new Date(status.lastUsedAt).toLocaleString()}
                </p>
              ) : null}
            </div>
          </div>
          {status.enabled ? (
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy}
                onClick={() => void regenerateRecoveryCodes()}
                variant="outline"
              >
                <RefreshCw aria-hidden />
                New recovery codes
              </Button>
              <Button
                disabled={busy}
                onClick={() => void disableTwoFactor()}
                variant="destructive"
              >
                Disable 2FA
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      {!status.enabled && !enrollment ? (
        <section className="admin-panel grid gap-6 rounded-2xl border border-white/8 bg-[#090909] p-6 md:grid-cols-[1fr_auto]">
          <div className="space-y-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-zinc-100">
                <Smartphone aria-hidden className="size-4 text-sky-300" />
                Connect an authenticator app
              </h2>
              <p className="mt-1 text-sm text-zinc-600">
                Confirm your current password before a new setup secret is
                issued.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="totp-label">Device label</Label>
                <Input
                  id="totp-label"
                  maxLength={80}
                  onChange={(event) => setLabel(event.target.value)}
                  value={label}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="totp-password">Current account password</Label>
                <Input
                  autoComplete="current-password"
                  id="totp-password"
                  maxLength={128}
                  onChange={(event) => setPassword(event.target.value)}
                  type="password"
                  value={password}
                />
              </div>
            </div>
          </div>
          <Button
            className="self-end"
            disabled={busy || label.trim().length < 2 || !password}
            onClick={() => void beginEnrollment()}
          >
            {busy ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <QrCode aria-hidden />
            )}
            Start setup
          </Button>
        </section>
      ) : null}

      {enrollment ? (
        <section className="admin-panel grid gap-7 rounded-2xl border border-sky-400/15 bg-[#090909] p-6 md:grid-cols-[300px_1fr]">
          <div className="rounded-2xl bg-white p-2">
            <Image
              alt="QR code for the AVL Network administrator authenticator"
              className="h-auto w-full"
              height={280}
              src={enrollment.qrCodeDataUrl}
              unoptimized
              width={280}
            />
          </div>
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold tracking-wider text-sky-300 uppercase">
                Scan or enter manually
              </p>
              <h2 className="mt-2 text-xl font-semibold text-zinc-50">
                Add AVL Network to your app
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-500">
                Account: {enrollment.accountLabel}. The setup expires in ten
                minutes.
              </p>
            </div>
            <div className="rounded-xl border border-white/8 bg-black/30 p-4">
              <p className="text-[10px] font-semibold tracking-wider text-zinc-600 uppercase">
                Manual setup key
              </p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <code className="text-sm tracking-[.16em] break-all text-zinc-200">
                  {enrollment.manualKey}
                </code>
                <Button
                  aria-label="Copy setup key"
                  onClick={() =>
                    void copy(
                      enrollment.manualKey.replaceAll(" ", ""),
                      "Setup key copied.",
                    )
                  }
                  size="icon"
                  variant="outline"
                >
                  <Clipboard aria-hidden />
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="totp-setup-code">Six-digit code</Label>
              <Input
                autoComplete="one-time-code"
                className="h-12 max-w-xs font-mono text-lg tracking-[.24em]"
                id="totp-setup-code"
                inputMode="numeric"
                maxLength={8}
                onChange={(event) => setSetupCode(event.target.value)}
                placeholder="123 456"
                value={setupCode}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy || setupCode.trim().length < 6}
                onClick={() => void completeEnrollment()}
              >
                {busy ? (
                  <LoaderCircle aria-hidden className="animate-spin" />
                ) : (
                  <Check aria-hidden />
                )}
                Verify and enable
              </Button>
              <Button
                disabled={busy}
                onClick={() => setEnrollment(null)}
                variant="outline"
              >
                Cancel
              </Button>
            </div>
          </div>
        </section>
      ) : null}

      {recoveryCodes ? (
        <section className="admin-panel rounded-2xl border border-amber-400/20 bg-amber-400/[.035] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-amber-100">
                <KeyRound aria-hidden className="size-4" />
                Save these recovery codes now
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-amber-100/55">
                Each code works once. They will not be displayed again. Store
                them outside this browser and never share them.
              </p>
            </div>
            <Button
              onClick={() =>
                void copy(recoveryCodes.join("\n"), "Recovery codes copied.")
              }
              variant="outline"
            >
              <Clipboard aria-hidden />
              Copy all
            </Button>
          </div>
          <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {recoveryCodes.map((recoveryCode) => (
              <code
                className="rounded-lg border border-amber-300/10 bg-black/30 px-3 py-2 text-center text-xs tracking-wider text-amber-50"
                key={recoveryCode}
              >
                {recoveryCode}
              </code>
            ))}
          </div>
          <Button className="mt-5" onClick={() => setRecoveryCodes(null)}>
            I have saved the codes
          </Button>
        </section>
      ) : null}
    </div>
  );
}
