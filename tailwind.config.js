/**
 * Tailwind theme. `fontFamily` splits the two roles: Google Sans Flex owns every heading
 * and display number, Inter stays the neutral face for body copy.
 *
 * Radius scale, kept consistent across screens:
 *   rounded-md 6px  · surfaces: hero panels, cards, sticky bars, dialogs
 *   rounded 4px     · controls: buttons, option rows, chips, tabs, badges
 *   rounded-full    · status pills, tags and progress bars only
 */
export default {
  darkMode: 'class',
  content: ['./index.html', './scripts/**/*.js', './seo/**/*.mjs'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Google Sans Flex', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: '#0b1220',
        brand: {
          50: '#eef4ff',
          100: '#dbe6ff',
          200: '#bed0ff',
          300: '#93b0ff',
          400: '#6086ff',
          500: '#3b5eff',
          600: '#2542e6',
          700: '#1e33b8',
          800: '#1e2f93',
          900: '#1e2c74',
          950: '#141c4a',
        },
        accent: {
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
        },
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(10px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'pop-in': { '0%': { opacity: '0', transform: 'scale(.97)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        'ring-pop': { '0%': { strokeDashoffset: 'var(--ring-offset)' } },
      },
      // Two entrances and one curve: a screen arrives in 320ms and an element
      // inside it in 220ms, both on the same easing. Every other transition in
      // the app reuses --ease-ui (styles/styles.css) so nothing feels like it
      // comes from a different app.
      animation: {
        'fade-up': 'fade-up .32s cubic-bezier(.22,.61,.36,1) both',
        'fade-in': 'fade-in .22s cubic-bezier(.22,.61,.36,1) both',
        'pop-in': 'pop-in .22s cubic-bezier(.22,.61,.36,1) both',
      },
      boxShadow: {
        // Elevation is a hairline plus one tight ambient shadow. The old `lift`
        // tinted its shadow brand-blue, which read as a coloured halo under
        // every card instead of as depth.
        card: '0 1px 2px rgba(15,23,42,.05)',
        lift: '0 1px 2px rgba(15,23,42,.06), 0 10px 24px -14px rgba(15,23,42,.28)',
      },
    },
  },
}
