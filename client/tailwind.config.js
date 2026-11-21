/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'media',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        accent: {
          50: '#eef7ff',
          100: '#d9edff',
          500: '#2878c7',
          600: '#1e64aa',
          700: '#1a5086',
        },
      },
      boxShadow: {
        card: '0 12px 30px -20px rgb(15 23 42 / 0.3)',
      },
    },
  },
  plugins: [],
};
