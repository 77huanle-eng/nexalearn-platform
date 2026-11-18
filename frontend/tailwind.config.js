/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // NexaLearn Brand System
        nexa: {
          bg: '#080D1C',
          bgSecondary: '#10182B',
          surface: '#16213A',
          orange: '#FF6A00',
          orangeLight: '#FF9D1E',
          orangeHover: '#EA580C',
          text: '#F8FAFC',
          textSecondary: '#AAB5C8',
          border: '#27334B',
          success: '#22C55E',
          warning: '#F59E0B',
          error: '#EF4444',
          info: '#3B82F6',
        },
        brand: {
          orange: '#FF6A00',
          orangeLight: '#FF9D1E',
          orangeHover: '#EA580C',
          500: '#FF6A00',
          600: '#EA580C',
          blue: '#3B82F6',
        },
        coursera: {
          blue: '#0056D2',
          blueHover: '#00419e',
          lightBlue: '#EBF3FF',
          dark: '#1f1f1f',
          muted: '#636363',
          border: '#D1D7DC',
          bgLight: '#F5F7FA',
        },
        slate: {
          950: '#020617',
          900: '#0f172a',
          850: '#141e33',
          800: '#1e293b',
        },
      },
      fontFamily: {
        sans: ['Open Sans', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      backdropBlur: {
        xs: '2px',
      }
    },
  },
  plugins: [],
}
