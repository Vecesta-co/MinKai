// Applies the saved theme before first paint to avoid a flash. Accent is
// validated as a slug, not a fixed list, so adding a theme stays a
// one-file change; unknown accents fall back via CSS (:where(:root)).
// Imported as a module from main.tsx so CSP can use script-src 'self'
// without 'unsafe-inline'.
export function applyTheme(): void {
  let mode = 'system';
  let accent = 'minkai-green';
  try {
    const raw = localStorage.getItem('minkai.theme');
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && ['light', 'dark', 'system'].indexOf(saved.mode) !== -1) {
        mode = saved.mode;
      }
      if (saved && typeof saved.accent === 'string' && /^[a-z][a-z0-9-]*$/.test(saved.accent)) {
        accent = saved.accent;
      }
    }
  } catch {
    mode = 'system';
    accent = 'minkai-green';
  }
  document.documentElement.setAttribute('data-mode', mode);
  document.documentElement.setAttribute('data-accent', accent);
}

applyTheme();
