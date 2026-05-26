/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class', // support class-based dark mode
  theme: {
    extend: {
      colors: {
        // Design system custom palettes (modern glass SaaS)
        brand: {
          50: '#f5f8ff',
          100: '#ebf1fe',
          200: '#dde7fe',
          300: '#c4d5fd',
          400: '#a3beeb',
          500: '#3b82f6', // primary blue
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
        },
        dark: {
          50: '#4b5563',
          100: '#374151',
          200: '#1f2937',
          300: '#111827',
          400: '#0b0f19', // sleek dark slate
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      backdropBlur: {
        xs: '2px',
      }
    },
  },
  plugins: [],
}
