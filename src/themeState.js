import { useEffect, useState } from "react";

// "night" | "day". Stored, and seeded from the OS preference the first time.
const KEY = "sk-theme";

const read = () => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "day" || saved === "night") return saved;
  } catch {
    /* private mode — fall through to the OS preference */
  }
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "day"
    : "night";
};

let current = typeof window === "undefined" ? "night" : read();
const listeners = new Set();

export const getTheme = () => current;

export const setTheme = (next) => {
  if (next === current) return;
  current = next;
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* not fatal — the theme just won't persist */
  }
  listeners.forEach((fn) => fn(next));
};

export const toggleTheme = () => setTheme(current === "night" ? "day" : "night");

export const subscribeTheme = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useTheme = () => {
  const [theme, set] = useState(current);
  useEffect(() => subscribeTheme(set), []);
  return theme;
};

// stamp it before first paint so there's no flash of the wrong time of day
if (typeof window !== "undefined") {
  document.documentElement.dataset.theme = current;
}
