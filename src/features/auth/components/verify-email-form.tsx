"use client";

import { useMutation } from "@tanstack/react-query";
import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  MailCheck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { services } from "@/services";

import { getAuthErrorMessage } from "../utils";

export function VerifyEmailForm() {
  const token = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.hash.slice(1)).get("token"),
    () => null,
  );
  const autoStarted = useRef(false);
  const verification = useMutation({
    mutationFn: (value: string) => services.auth.verifyEmail({ token: value }),
  });

  async function verify() {
    if (!token) return;
    await verification.mutateAsync(token);
    window.history.replaceState(null, "", window.location.pathname);
  }

  useEffect(() => {
    if (!token || autoStarted.current) return;
    autoStarted.current = true;
    void verification
      .mutateAsync(token)
      .then(() => {
        window.history.replaceState(null, "", window.location.pathname);
      })
      .catch(() => undefined);
  }, [token, verification]);

  if (verification.isSuccess) {
    const reviewRequired = verification.data.status === "review_required";
    const canSignIn = Boolean(verification.data.pilotId) && !reviewRequired;
    return (
      <div className="space-y-6">
        <Alert variant="success">
          <CircleCheck aria-hidden="true" />
          <AlertTitle>
            {reviewRequired
              ? "Email verified · review pending"
              : "Email verified"}
          </AlertTitle>
          <AlertDescription>{verification.data.message}</AlertDescription>
        </Alert>
        {canSignIn ? (
          <Button asChild className="w-full">
            <Link href="/sign-in">Continue to sign in</Link>
          </Button>
        ) : reviewRequired ? null : (
          <Button asChild className="w-full" variant="secondary">
            <Link href="/sign-in">Return to sign in</Link>
          </Button>
        )}
      </div>
    );
  }

  const error = verification.error
    ? getAuthErrorMessage(
        verification.error,
        "This verification link could not be accepted.",
      )
    : !token
      ? "The verification token is missing from this link."
      : null;

  return (
    <div className="space-y-6">
      {error ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Unable to verify email</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Button
        className="w-full"
        disabled={!token || verification.isPending}
        onClick={() => void verify()}
        size="lg"
      >
        {verification.isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <MailCheck aria-hidden="true" />
        )}
        {verification.isPending ? "Verifying…" : "Verify email address"}
      </Button>
      <Button asChild className="w-full" variant="ghost">
        <Link href="/sign-in">Return to sign in</Link>
      </Button>
    </div>
  );
}
