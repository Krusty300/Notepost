export const ACCENTS = [
  { value: "teal", label: "Teal", color: "#007d66" },
  { value: "emerald", label: "Emerald", color: "#047857" },
  { value: "cyan", label: "Cyan", color: "#0e7490" },
  { value: "amber", label: "Amber", color: "#a16207" },
  { value: "rose", label: "Rose", color: "#be123c" },
] as const;

export type Accent = (typeof ACCENTS)[number]["value"];

export const ACCENT_VALUES = ACCENTS.map((accent) => accent.value);
export const ACCENT_STORAGE_KEY = "notes-accent";
export const CONTRAST_STORAGE_KEY = "notes-contrast";

export function isAccent(value: string | null | undefined): value is Accent {
  return Boolean(value && ACCENT_VALUES.includes(value as Accent));
}

export function readAppearance() {
  const root = document.documentElement;
  const storedAccent = root.dataset.accent;

  return {
    accent: isAccent(storedAccent) ? storedAccent : ("teal" as Accent),
    highContrast: root.dataset.contrast === "high",
  };
}

export function applyAppearance(accent: Accent, highContrast: boolean) {
  const root = document.documentElement;
  const contrast = highContrast ? "high" : "normal";

  root.dataset.accent = accent;
  root.dataset.contrast = contrast;

  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, accent);
    localStorage.setItem(CONTRAST_STORAGE_KEY, contrast);
  } catch {
    // Storage can be unavailable in private browsing; the in-memory change still applies.
  }
}
