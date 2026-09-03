import { isApiProblemError } from "@/services";

const protectedDestinations = [
  "/dashboard",
  "/flight-plan",
  "/flight-history",
  "/statistics",
  "/profile",
  "/settings",
  "/radar",
] as const;

export function resolveSafeReturnTo(value: string | undefined): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(value)
  ) {
    return "/dashboard";
  }

  let destination: URL;
  try {
    destination = new URL(value, "https://avl-network.local");
  } catch {
    return "/dashboard";
  }

  if (destination.origin !== "https://avl-network.local") {
    return "/dashboard";
  }

  const normalizedValue =
    destination.pathname + destination.search + destination.hash;
  const matchesProtectedRoute = protectedDestinations.some(
    (path) =>
      normalizedValue === path ||
      normalizedValue.startsWith(path + "/") ||
      normalizedValue.startsWith(path + "?") ||
      normalizedValue.startsWith(path + "#"),
  );

  return matchesProtectedRoute ? normalizedValue : "/dashboard";
}

export function getAuthErrorMessage(
  error: unknown,
  fallback = "We could not complete that request. Try again.",
): string {
  if (isApiProblemError(error)) {
    return error.problem.detail ?? error.problem.title ?? fallback;
  }

  return error instanceof Error && error.message ? error.message : fallback;
}

export function getAuthFieldError(
  error: unknown,
  field: string,
): string | undefined {
  if (!isApiProblemError(error)) {
    return undefined;
  }

  return error.problem.errors?.[field]?.[0];
}
