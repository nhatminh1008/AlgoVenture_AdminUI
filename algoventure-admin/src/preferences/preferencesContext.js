import { createContext, useContext } from "react";
import { translateToEnglish } from "./english";
export const PreferencesContext = createContext({ language: "vi", theme: "light" });
export const usePreferences = () => useContext(PreferencesContext);
export const useLocale = () => usePreferences().language === "en" ? "en-US" : "vi-VN";
const vietnamese = vi => vi;
const english = (vi, en) => en ?? translateToEnglish(vi);
export const useText = () => usePreferences().language === "en" ? english : vietnamese;
