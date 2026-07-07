import typography from '@tailwindcss/typography';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  // Light-theme only. We keep the class strategy (not media) so existing
  // `dark:xxx` utility classes scattered across components never fire —
  // nothing in the app adds the `.dark` class to <html> anymore.
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: { 950: '#0f172a', 900: '#1e293b', 800: '#334155', 700: '#475569' },
        line: '#e2e8f0',
        teal: { 300: '#7dd3fc', 400: '#38bdf8', 500: '#0ea5e9', 600: '#0284c7' },
        mute: '#64748b',
      },
      // Resolve Tailwind's font-sans (the default applied via Preflight) to
      // Lexend so utility-styled components match the global CSS.
      fontFamily: {
        sans: ['Lexend', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [
    // @tailwindcss/typography — the `prose` class used on /terms and /privacy.
    typography,
  ],
};
