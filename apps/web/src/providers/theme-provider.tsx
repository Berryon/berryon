import {
  type ReactNode,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "berryon-theme";

type ThemeStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface ThemeProviderState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedTheme: ResolvedTheme;
}

type ThemeRoot = {
  classList: Pick<DOMTokenList, "add" | "remove">;
  style: Pick<CSSStyleDeclaration, "colorScheme">;
};

const ThemeContext = createContext<ThemeProviderState | undefined>(undefined);

export function resolveTheme(theme: Theme, prefersDark: boolean): ResolvedTheme {
  if (theme === "system") {
    return prefersDark ? "dark" : "light";
  }

  return theme;
}

export function getStoredTheme(storage?: Pick<Storage, "getItem"> | null): Theme {
  let value: string | null | undefined;
  try {
    value = storage?.getItem(THEME_STORAGE_KEY);
  } catch {
    return "system";
  }

  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }

  return "system";
}

export function applyResolvedTheme(
  root: ThemeRoot,
  resolvedTheme: ResolvedTheme,
) {
  root.classList.remove("dark");
  if (resolvedTheme === "dark") {
    root.classList.add("dark");
  }
  root.style.colorScheme = resolvedTheme;
}

export function persistTheme(
  storage: Pick<Storage, "setItem" | "removeItem"> | null,
  theme: Theme,
) {
  if (!storage) {
    return;
  }

  try {
    if (theme === "system") {
      storage.removeItem(THEME_STORAGE_KEY);
      return;
    }

    storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {}
}

function getBrowserStorage(): ThemeStorage | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getSystemThemeQuery() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return null;
  }

  return window.matchMedia("(prefers-color-scheme: dark)");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => getStoredTheme(getBrowserStorage()));
  const [prefersDark, setPrefersDark] = useState(() => getSystemThemeQuery()?.matches ?? false);

  const resolvedTheme = useMemo(() => resolveTheme(theme, prefersDark), [theme, prefersDark]);

  useEffect(() => {
    const root = document.documentElement;
    applyResolvedTheme(root, resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    const mediaQuery = getSystemThemeQuery();
    if (!mediaQuery) {
      return;
    }

    const handleChange = (event: MediaQueryListEvent) => {
      if (theme === "system") {
        setPrefersDark(event.matches);
      }
    };

    setPrefersDark(mediaQuery.matches);
    mediaQuery.addEventListener("change", handleChange);

    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, [theme]);

  const setTheme = (nextTheme: Theme) => {
    setThemeState(nextTheme);
    persistTheme(getBrowserStorage(), nextTheme);
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
