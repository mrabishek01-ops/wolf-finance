/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {
    fontFamily: { sans: ['Inter','system-ui','sans-serif'] },
    colors: { wolf: { navy:'#0b1220', emerald:'#10b981', coral:'#fb7185', purple:'#a78bfa', orange:'#fb923c' } },
    boxShadow: { card: '0 10px 30px rgba(0,0,0,.18)' }
  }},
  plugins: []
};
