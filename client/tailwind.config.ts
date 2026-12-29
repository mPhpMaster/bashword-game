import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Space Grotesk', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Cairo', 'system-ui', 'sans-serif'],
      },
      colors: {
        paper: '#FFF7F0',
        ink: '#2D1A12',
        muted: '#8C6250',
        bash: '#F43F5E',
        cobalt: '#7C3AED',
        coral: '#FF5E62',
        peach: '#FF9966',
        amberpop: '#F59E0B',
        mint: '#10B981',
      },
      boxShadow: {
        card: '0 14px 36px -10px rgba(234, 88, 12, 0.14), 0 4px 12px -4px rgba(45, 26, 18, 0.06)',
        'card-sm': '0 6px 18px -6px rgba(234, 88, 12, 0.14), 0 2px 6px -2px rgba(45, 26, 18, 0.05)',
        'card-lg': '0 20px 44px -12px rgba(234, 88, 12, 0.2)',
        coral: '0 12px 28px -6px rgba(255, 94, 98, 0.4)',
        violet: '0 10px 24px -6px rgba(124, 58, 237, 0.35)',
      },
    },
  },
  plugins: [],
} satisfies Config;
