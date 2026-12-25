import { create } from "zustand";
import type { Snapshot, Bulletins } from "@metro/shared-types";

export type Theme = "light" | "dark";
export function saved(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function persist(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private/restricted storage. */
  }
}
type Store = {
  sources?: Bulletins;
  snapshot: Snapshot | null;
  setSnapshot: (snapshot: Snapshot | null) => void;
  now: number;
  connected: boolean;
  loading: boolean;
  error: string | null;
  paused: boolean;
  reducedMotion: boolean;
  theme: Theme;

  toggleTheme: () => void;
  togglePaused: () => void;
};
const storedTheme = saved("metro-theme");
export const useSnapshotStore = create<Store>((set, get) => ({
  snapshot: null,
  setSnapshot: (snapshot) => set({ snapshot }),
  now: Date.now() / 1000,
  connected: false,
  loading: true,
  error: null,
  paused: false,
  reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
  theme:
    storedTheme === "light" || storedTheme === "dark"
      ? storedTheme
      : matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light",
  toggleTheme: () => {
    const theme = get().theme === "dark" ? "light" : "dark";
    persist("metro-theme", theme);
    set({ theme });
  },
  togglePaused: () => set({ paused: !get().paused }),
}));
