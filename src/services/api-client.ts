import type { ProblemDetails } from "@/contracts";
import { publicEnvironment } from "@/lib/env";

import { ApiProblemError } from "./api-error";

let refreshRequest: Promise<void> | null = null;

function apiUrl(path: string): string {
  return `${publicEnvironment.apiBaseUrl?.replace(/\/$/, "") ?? ""}${path}`;
}

async function responseError(response: Response): Promise<ApiProblemError> {
  let problem: ProblemDetails;
  try {
    problem = (await response.json()) as ProblemDetails;
  } catch {
    problem = {
      status: response.status,
      title: "API request failed",
      detail: response.statusText,
    };
  }
  return new ApiProblemError(problem);
}

async function refreshSession(): Promise<void> {
  refreshRequest ??= fetch(apiUrl("/api/v1/auth/refresh"), {
    method: "POST",
    credentials: "include",
    headers: { Accept: "application/json" },
  })
    .then(async (response) => {
      if (!response.ok) throw await responseError(response);
    })
    .finally(() => {
      refreshRequest = null;
    });
  return refreshRequest;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(apiUrl(path), {
    ...init,
    credentials: "include",
    headers,
  });
  if (
    response.status === 401 &&
    allowRefresh &&
    path !== "/api/v1/auth/refresh"
  ) {
    await refreshSession();
    return apiRequest<T>(path, init, false);
  }
  if (!response.ok) throw await responseError(response);
  if (response.status === 204) return null as T;
  return (await response.json()) as T;
}
