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
        paper: '#FAF7F2',
        ink: '#18181B',
        bash: '#FF4D4F',
        cobalt: '#2563EB',
        amberpop: '#F59E0B',
        mint: '#10B981',
      },
      boxShadow: {
        card: '4px 4px 0px #18181B',
        'card-sm': '2px 2px 0px #18181B',
        'card-lg': '6px 6px 0px #18181B',
      },
    },
  },
  plugins: [],
} satisfies Config;
