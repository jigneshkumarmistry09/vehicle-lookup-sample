// Tailwind config with dark mode (class) and brand color abstraction.
import colors from 'tailwindcss/colors'

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ["./index.html","./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Change 'indigo' below to another tailwind palette (e.g., colors.sky, colors.violet)
        brand: colors.indigo
      },
      fontFamily: {
        sans: ['ui-sans-serif','system-ui','-apple-system','Segoe UI','Roboto','Helvetica','Arial','Noto Sans','Apple Color Emoji','Segoe UI Emoji','Segoe UI Symbol']
      }
    }
  },
  plugins: []
}
