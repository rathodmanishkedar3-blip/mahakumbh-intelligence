import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        mono: {
          black: 'var(--mono-black)',
          secondary: 'var(--mono-secondary)',
          surface: 'var(--mono-secondary)',
          card: 'var(--mono-card)',
          elevated: 'var(--mono-elevated)',
          border: 'var(--mono-border)',
          white: 'var(--mono-white)',
          text: 'var(--mono-text)',
          grey: 'var(--mono-grey)',
          muted: 'var(--mono-muted)',
          light: 'var(--mono-light)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Geist', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
