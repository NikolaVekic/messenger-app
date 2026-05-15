/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Text",
          "SF Pro Display",
          "Inter",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.08)",
        bubble: "0 1px 1px rgba(0,0,0,0.05)",
      },
      colors: {
        surface: {
          DEFAULT: "rgb(var(--c-surface) / <alpha-value>)",
          muted: "rgb(var(--c-surface-muted) / <alpha-value>)",
          subtle: "rgb(var(--c-surface-subtle) / <alpha-value>)",
        },
        line: "rgb(var(--c-line) / <alpha-value>)",
        ink: {
          DEFAULT: "rgb(var(--c-ink) / <alpha-value>)",
          muted: "rgb(var(--c-ink-muted) / <alpha-value>)",
          faint: "rgb(var(--c-ink-faint) / <alpha-value>)",
        },
        brand: {
          DEFAULT: "rgb(var(--c-brand) / <alpha-value>)",
          hover: "rgb(var(--c-brand-hover) / <alpha-value>)",
        },
      },
      keyframes: {
        // Auth → app transition: pure opacity, no transform. The slight
        // scale/translate version felt motion-sicky for some users; an
        // opacity crossfade reads as "the screen swapped" without
        // implying any spatial motion.
        "auth-leave": {
          "0%": { opacity: "1" },
          "100%": { opacity: "0" },
        },
        "app-enter": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "typing-dot": {
          "0%, 60%, 100%": { opacity: "0.25", transform: "translateY(0)" },
          "30%": { opacity: "1", transform: "translateY(-2px)" },
        },
        "reaction-pop": {
          "0%": { transform: "scale(0.85)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        "toast-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        "auth-leave": "auth-leave 220ms ease-out forwards",
        "app-enter": "app-enter 240ms ease-out both",
        "fade-in": "fade-in 160ms ease-out both",
        "typing-dot": "typing-dot 1.2s infinite ease-in-out",
        "reaction-pop": "reaction-pop 140ms ease-out both",
        "toast-in": "toast-in 180ms ease-out both",
      },
    },
  },
  plugins: [],
};
