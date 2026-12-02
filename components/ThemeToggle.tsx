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
      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-bull/40 hover:text-fg"
    >
      <span aria-hidden>{dark ? "☀️" : "🌙"}</span>
      <span className="hidden sm:inline">{dark ? "纸媒" : "终端"}</span>
    </button>
  );
}
