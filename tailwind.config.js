/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Pastel sage / mint green (brand utama)
        brand: {
          50: '#f3f9f5',
          100: '#e3f1e8',
          200: '#c8e3d2',
          300: '#a3ceb4',
          400: '#7ab392',
          500: '#5a9474',
          600: '#45795d',
          700: '#38624c',
          800: '#2e4f3e',
          900: '#274234',
        },
        // Very soft pastel pink (blush)
        blush: {
          50: '#fff9fb',
          100: '#fdf0f4',
          200: '#fbe2ea',
          300: '#f6cad8',
          400: '#eea5bd',
          500: '#df7d9e',
          600: '#c55c80',
          700: '#a44465',
          800: '#883955',
          900: '#72334a',
        },
        // Soft pastel mint-sage accent
        sage: {
          50: '#f5faf6',
          100: '#e8f4ec',
          200: '#d2eadb',
          300: '#b0d8c0',
          400: '#85be9d',
          500: '#5f9c7a',
          600: '#497f62',
          700: '#3c6750',
          800: '#335342',
          900: '#2b4537',
        },
      },
    },
  },
  plugins: [],
};
