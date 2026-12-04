import { Monitor, Moon, Sun } from "lucide-react";
import { usePreferences, useText } from "./preferencesContext";
import "./ThemeToggle.css";

export default function ThemeToggle() {
  const { theme, setTheme } = usePreferences();
  const text = useText();
  const dark = theme === "dark";
  return (
    <button type="button" className="portal-theme-toggle" role="switch" aria-checked={dark}
      aria-label={text("Chế độ tối", "Dark mode")}
      onClick={() => setTheme(dark ? "light" : "dark")}>
      <span className="theme-switch-sky" aria-hidden="true">
        <span className="theme-switch-clouds" />
        <span className="theme-switch-stars" />
        <span className="theme-switch-thumb">
          <span className="theme-switch-moon" />
        </span>
      </span>
    </button>
  );
}

export function ThemeCycleToggle() {
  const { themePreference, setTheme } = usePreferences();
  const text = useText();
  const modes = [
    { value: "light", label: text("Sáng", "Light"), icon: Sun },
    { value: "dark", label: text("Tối", "Dark"), icon: Moon },
    { value: null, label: text("Tự động", "Auto"), icon: Monitor },
  ];
  const index = modes.findIndex(({ value }) => value === themePreference);
  const current = modes[index] ?? modes[2];
  const next = modes[(index + 1) % modes.length];
  const Icon = current.icon;
  const label = text(
    `Chế độ màu: ${current.label}. Chuyển sang ${next.label}.`,
    `Color mode: ${current.label}. Switch to ${next.label}.`,
  );

  return <button type="button" className="theme-cycle-toggle" aria-label={label} title={label}
    onClick={() => setTheme(next.value)}>
    <Icon size={20} aria-hidden="true" />
  </button>;
}
