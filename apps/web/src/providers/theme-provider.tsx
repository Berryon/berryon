import { type ReactNode, createContext, useContext, useEffect } from "react";

interface ThemeProviderState {
  theme: "dark";
  setTheme: (theme: "dark") => void;
  resolvedTheme: "dark";
}

const ThemeContext = createContext<ThemeProviderState | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <ThemeContext.Provider
      value={{ theme: "dark", setTheme: () => {}, resolvedTheme: "dark" }}
    >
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
