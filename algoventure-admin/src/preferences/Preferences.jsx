import { useEffect, useState } from "react";
import { PreferencesContext } from "./preferencesContext";

const darkColorScheme = "(prefers-color-scheme: dark)";

export function PreferencesProvider({ children }) {
  const [language, setLanguage] = useState(() => localStorage.getItem("portal.language") === "en" ? "en" : "vi");
  const [themePreference, setTheme] = useState(() => {
    const storedTheme = localStorage.getItem("portal.theme");
    return storedTheme === "light" || storedTheme === "dark" ? storedTheme : null;
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(darkColorScheme).matches);
  const theme = themePreference ?? (systemDark ? "dark" : "light");

  useEffect(() => {
    const media = window.matchMedia(darkColorScheme);
    const updateTheme = (event) => setSystemDark(event.matches);
    media.addEventListener("change", updateTheme);
    updateTheme(media);
    return () => media.removeEventListener("change", updateTheme);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem("portal.language", language);
  }, [language]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (themePreference) localStorage.setItem("portal.theme", themePreference);
    else localStorage.removeItem("portal.theme");
  }, [themePreference]);

  return <PreferencesContext.Provider value={{ language, setLanguage, theme, themePreference, setTheme }}>
    {children}
  </PreferencesContext.Provider>;
}
