/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#090A0F",
        surface: "#12141C",
        "surface-raised": "#1A1D27",
        "surface-hover": "#222634",
        border: "#262B3A",
        "border-subtle": "#1B1F2B",
        accent: {
          green: "#10B981", // UNCC Green vibe
          gold: "#F59E0B",  // UNCC Gold vibe
          purple: "#8B5CF6",
          blue: "#3B82F6",
          cyan: "#06B6D4",
          rose: "#F43F5E",
        },
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      boxShadow: {
        "glow-green": "0 0 20px -5px rgba(16, 185, 129, 0.3)",
        "glow-purple": "0 0 20px -5px rgba(139, 92, 246, 0.3)",
        "glow-blue": "0 0 20px -5px rgba(59, 130, 246, 0.3)",
      },
    },
  },
  plugins: [],
};
