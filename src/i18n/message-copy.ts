import { useMessages } from "next-intl";

export function messageCopyKey(value: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  const semantic =
    value
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^\p{Letter}\p{Number}]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 56) || "message";
  return `${semantic}_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function useMessageCopy() {
  const messages = useMessages();
  const copy =
    messages.Copy &&
    typeof messages.Copy === "object" &&
    !Array.isArray(messages.Copy)
      ? (messages.Copy as Record<string, unknown>)
      : {};
  return (value: string) => {
    const key = messageCopyKey(value);
    const translated = copy[key];
    // Components may receive already-localized or data-derived strings. Those
    // must pass through unchanged instead of being translated a second time.
    return typeof translated === "string" ? translated : value;
  };
}
