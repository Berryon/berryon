import { type ReactNode, createContext, useContext, useEffect } from "react";

export type ResolvedTheme = "dark";

interface ThemeProviderState {
  resolvedTheme: ResolvedTheme;
}

const ThemeContext = createContext<ThemeProviderState>({ resolvedTheme: "dark" });

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("dark");
    root.style.colorScheme = "dark";
  }, []);

  return (
    <ThemeContext.Provider value={{ resolvedTheme: "dark" }}>{children}</ThemeContext.Provider>
  );
}

// xxxx
export function useTheme() {
  return useContext(ThemeContext);
}
