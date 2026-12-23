export type Theme = "auto" | "light" | "dark";
const KEY = "mtplan:theme";
export function readTheme(): Theme { try { const saved = localStorage.getItem(KEY); return saved === "dark" || saved === "light" ? saved : "auto"; } catch { return "auto"; } }
export function applyTheme(theme: Theme): void {
  const dark = theme === "dark" || (theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#12181d" : "#eceff0");
}
export function saveTheme(theme: Theme): void { try { if (theme === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, theme); } catch { /* keeps working for this visit */ } applyTheme(theme); }
export function watchTheme(): () => void { const query = matchMedia("(prefers-color-scheme: dark)"), update = () => applyTheme(readTheme()); update(); query.addEventListener("change", update); return () => query.removeEventListener("change", update); }
