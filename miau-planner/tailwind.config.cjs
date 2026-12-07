/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        miau: {
          DEFAULT: '#7C4DFF',
          500: '#7C4DFF',
          600: '#6A3BF0',
          700: '#5B2FD6',
          400: '#8A4BFF',
          300: '#A98BFF',
          100: '#EBE5FF',
          50: '#F5F2FF'
        },
        ink: '#1E1B4B',
        canvas: { light: '#F8FAFC', dark: '#0F172A' },
        status: {
          idea: '#94A3B8',
          design: '#F59E0B',
          review: '#3B82F6',
          approved: '#8B5CF6',
          scheduled: '#10B981',
          published: '#059669'
        }
      },
      fontFamily: {
        sans: ['"Segoe UI Variable"', '"Segoe UI"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Segoe UI Black"', '"Arial Black"', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 2px rgba(30,27,75,.06), 0 1px 3px rgba(30,27,75,.08)',
        drawer: '-12px 0 40px rgba(30,27,75,.18)'
      }
    }
  },
  plugins: []
}
