import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { createElement, Fragment, type ReactNode } from "react";
import { afterEach, vi } from "vitest";

import englishMessages from "../../messages/en.json";

vi.mock("next-intl", () => ({
  NextIntlClientProvider: ({ children }: { children: ReactNode }) =>
    createElement(Fragment, null, children),
  useLocale: () => "en",
  useMessages: () => englishMessages,
  useTranslations: (namespace?: string) => {
    return (key: string, values?: Record<string, string | number>) => {
      const path = [namespace, key].filter(Boolean);
      let current: unknown = englishMessages;
      for (const segment of path) {
        if (
          typeof current !== "object" ||
          current === null ||
          !(segment! in current)
        )
          return key;
        current = (current as Record<string, unknown>)[segment!];
      }
      if (typeof current !== "string") return key;
      return current.replace(/\{(\w+)\}/g, (_, name: string) =>
        String(values?.[name] ?? `{${name}}`),
      );
    };
  },
}));

class IntersectionObserverMock implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = "0px";
  readonly thresholds = [0];

  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    void callback;
    void options;
  }

  disconnect() {}

  observe() {}

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  unobserve() {}
}

globalThis.IntersectionObserver = IntersectionObserverMock;

class StorageMock implements Storage {
  private values = new Map<string, string>();
  get length() {
    return this.values.size;
  }
  clear() {
    this.values.clear();
  }
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

if (typeof window !== "undefined") {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: new StorageMock(),
  });
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    value: new StorageMock(),
  });
  Object.defineProperty(window, "scrollTo", {
    configurable: true,
    value: () => {},
  });
}

afterEach(() => {
  if (typeof window !== "undefined") {
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();
  }
});
