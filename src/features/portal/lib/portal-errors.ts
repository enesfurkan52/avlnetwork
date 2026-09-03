import { isApiProblemError } from "@/services";

export function getPortalErrorMessage(
  error: unknown,
  fallback = "The pilot workspace could not complete this request.",
): string {
  if (isApiProblemError(error)) {
    return error.problem.detail ?? error.problem.title ?? fallback;
  }

  return error instanceof Error && error.message ? error.message : fallback;
}
