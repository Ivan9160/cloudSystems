// Persistent, accessible light/dark theme switch.
import { useState } from "react";
import { Icon } from "./Icon";

export function ThemeSwitch() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");

  function toggle() {
    const next = !dark;
    const theme = next ? "dark" : "light";

    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content",
      next ? "#101e19" : "#f1f3ec"
    );
    setDark(next);

    try {
      localStorage.setItem("cloudsync_theme", theme);
    } catch {
      return;
    }
  }

  return (
    <button
      className="theme-switch"
      type="button"
      role="switch"
      aria-label="Dark theme"
      aria-checked={dark}
      title={dark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={toggle}
    >
      <Icon name="sun" size={15} />
      <Icon name="moon" size={15} />
      <span className="theme-thumb" aria-hidden="true">
        <Icon name={dark ? "moon" : "sun"} size={15} />
      </span>
    </button>
  );
}
