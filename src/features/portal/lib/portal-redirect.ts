import { resolveSafeReturnTo } from "@/features/auth";

export function buildPortalReturnTo(
  pathname: string,
  search = "",
  hash = "",
): string {
  return resolveSafeReturnTo(`${pathname}${search}${hash}`);
}

export function buildPortalSignInHref(returnTo: string): string {
  const safeReturnTo = resolveSafeReturnTo(returnTo);
  const params = new URLSearchParams({ returnTo: safeReturnTo });
  return `/sign-in?${params.toString()}`;
}
