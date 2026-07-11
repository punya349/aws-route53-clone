"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Theme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // The inline script in the root layout already applied the correct class
  // to <html> before hydration — this just reads that back into state so
  // toggleTheme() and consumers (e.g. the Toaster) know the current value.
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    // Deliberately deferred until after hydration: reading document here (vs. a
    // lazy useState initializer) keeps the client's first render matching the
    // server's "light" default, avoiding a hydration mismatch, then corrects
    // the state right after mount to match what the pre-hydration script set.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  function toggleTheme() {
    setTheme((current) => {
      const next: Theme = current === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      window.localStorage.setItem("theme", next);
      return next;
    });
  }

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
