/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["DM Sans", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      colors: {
        ink: { 950: "#0b1220", 900: "#111827", 800: "#1f2937" },
        accent: { DEFAULT: "#38bdf8", dim: "#0ea5e9" },
        danger: "#f87171",
        warn: "#fbbf24",
      },
    },
  },
  plugins: [],
};
