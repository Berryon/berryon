import { createContext, type ReactNode, useContext } from "react";

export type ResolvedTheme = "dark";

interface ThemeProviderState {
  resolvedTheme: ResolvedTheme;
}

const ThemeContext = createContext<ThemeProviderState>({ resolvedTheme: "dark" });

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeContext.Provider value={{ resolvedTheme: "dark" }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
