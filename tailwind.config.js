/** @type {import('tailwindcss').Config} */

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    container: {
      center: true,
    },
    extend: {
      colors: {
        bg: '#0a0a0a',
        card: '#1a1a2e',
        accent: {
          DEFAULT: '#00ff88',
          dim: '#00cc6a',
        },
        warn: '#ff6b35',
        border: '#2a2a3e',
        text: {
          primary: '#e0e0e0',
          secondary: '#888888',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'monospace'],
        sans: ['IBM Plex Sans', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
