import net from "node:net";

export function normalizeTransportClientIp(
  value: string | null | undefined,
): string | null {
  if (!value) return null;

  let candidate = value.split(",", 1)[0]?.trim() ?? "";
  if (candidate.startsWith("[") && candidate.includes("]")) {
    candidate = candidate.slice(1, candidate.indexOf("]"));
  } else if (
    candidate.includes(".") &&
    candidate.lastIndexOf(":") > candidate.lastIndexOf(".") &&
    /^\d{1,5}$/.test(candidate.slice(candidate.lastIndexOf(":") + 1))
  ) {
    candidate = candidate.slice(0, candidate.lastIndexOf(":"));
  }

  if (candidate.toLowerCase().startsWith("::ffff:"))
    candidate = candidate.slice(7);

  return net.isIP(candidate) ? candidate : null;
}
