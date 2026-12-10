/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        pitch: "var(--bg-pitch)",
        muted: "var(--bg-muted)",
        "muted-hover": "var(--bg-subtle-hover)",
        line: "var(--border-subtle)",
        "line-strong": "var(--border-strong)",
        ink: "var(--ink-primary)",
        "ink-muted": "var(--ink-secondary)",
        accent: "var(--accent)",
        "accent-dark": "var(--accent-dark)",
        "accent-hover": "var(--accent-hover)",
        "accent-contrast": "var(--accent-contrast)",
        "accent-soft": "var(--accent-soft)",
        "accent-line": "var(--accent-border)",
        "supersub-bg": "var(--supersub-bg)",
        "supersub-ink": "var(--supersub-ink)",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        popover: "var(--shadow-popover)",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
