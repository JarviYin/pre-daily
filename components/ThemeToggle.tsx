"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "predaily.theme";
const listeners = new Set<() => void>();

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function getServerSnapshot(): boolean {
  return false;
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function toggle() {
    const next = !dark;
    if (next) {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      /* storage unavailable — session toggle still works */
    }
    for (const cb of listeners) cb();
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "切换为日间纸媒主题" : "切换为暗色终端主题"}
      title={dark ? "切换为日间纸媒主题" : "切换为暗色终端主题"}
      className="inline-flex cursor-pointer items-center gap-1.5 border border-line px-2 py-1 text-[11px] text-muted transition-colors hover:border-fg hover:text-fg"
    >
      {dark ? (
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <circle cx="8" cy="8" r="3" />
          <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" strokeLinecap="round" />
        </svg>
      ) : (
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M13.5 9.8A5.8 5.8 0 0 1 6.2 2.5a5.8 5.8 0 1 0 7.3 7.3Z" strokeLinejoin="round" />
        </svg>
      )}
      <span className="hidden sm:inline">{dark ? "纸媒" : "暗色"}</span>
    </button>
  );
}
