import type { Config } from 'tailwindcss'

export default {
  content: ['./src/**/*.{ts,tsx}'],
  // Safelist: classes used only as object-property string values (Tailwind scanner blind spot)
  safelist: [
    'border-blue-500',   'text-blue-500',
    'border-amber-500',  'text-amber-500',
    'border-green-500',  'text-green-500',
    'border-purple-500', 'text-purple-500',
  ],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Theme tokens (dark default, light via [data-theme="light"]): see globals.css
        background: 'hsl(var(--background))',
        foreground:  'hsl(var(--foreground))',
        card:        'hsl(var(--card))',
        'card-foreground': 'hsl(var(--card-foreground))',
        border:      'hsl(var(--border))',
        input:       'hsl(var(--input))',
        primary:     'hsl(var(--primary))',
        'primary-foreground': 'hsl(var(--primary-foreground))',
        secondary:   'hsl(var(--secondary))',
        'secondary-foreground': 'hsl(var(--secondary-foreground))',
        muted:       'hsl(var(--muted))',
        'muted-foreground': 'hsl(var(--muted-foreground))',
        accent:      'hsl(var(--accent))',
        'accent-foreground': 'hsl(var(--accent-foreground))',
        destructive: 'hsl(var(--destructive))',
        'destructive-foreground': 'hsl(var(--destructive-foreground))',
        ring:        'hsl(var(--ring))',
        'chart-grid': 'hsl(var(--chart-grid))',
        'chart-axis': 'hsl(var(--chart-axis))',
      },
    },
  },
  plugins: [],
} satisfies Config
