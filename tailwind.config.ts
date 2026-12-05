import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0a0e17",
        panel: "#111724",
        panel2: "#161e2e",
        line: "#232d40",
        ink: "#e6ebf3",
        muted: "#8b97ab",
        faint: "#5d6a80",
        brand: { DEFAULT: "#6d8cff", soft: "#9db2ff", dim: "#3b4fa3" },
        churn: "#f2617a",
        stay: "#34d399",
        warn: "#f5b544",
      },
      fontFamily: {
        sans: ['"Inter Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono Variable"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
