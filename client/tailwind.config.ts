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
        paper: '#F5F3FA',
        ink: '#141414',
        muted: '#575366',
        quizpurple: '#7B4CE2',
        quizpurpledark: '#6236C9',
        quizyellow: '#F2DC24',
        quizyellowhover: '#FFE93B',
        bash: '#FF4757',
        cobalt: '#7B4CE2',
        coral: '#FF4757',
        peach: '#F2DC24',
        amberpop: '#F2DC24',
        mint: '#2ED573',
      },
      boxShadow: {
        card: '0 4px 0 #141414',
        'card-sm': '0 3px 0 #141414',
        'card-lg': '0 6px 0 #141414',
        coral: '0 4px 0 #141414',
        violet: '0 4px 0 #141414',
      },
    },
  },
  plugins: [],
} satisfies Config;
