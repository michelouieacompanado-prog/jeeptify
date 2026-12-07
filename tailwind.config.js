/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#F3F1EC',
        surface: '#FFFFFF',
        accent: {
          DEFAULT: '#007AFF',
          hover: '#0062CC',
          subtle: '#EBF4FF',
        },
        transit: {
          text: '#1C1C1E',
          secondary: '#545459',     // AA contrast >= 4.5:1 on white
          tertiary: '#8E8E93',      // Decorative or disabled only
          border: '#E5E5EA',
          borderSubtle: 'rgba(0, 0, 0, 0.08)',
        },
      },
      borderRadius: {
        sheet: '14px',
        card: '14px',
        control: '8px',
        badge: '6px',
      },
      boxShadow: {
        float: '0 4px 24px rgba(0, 0, 0, 0.08)',
        subtle: '0 1px 3px rgba(0, 0, 0, 0.04)',
        sheet: '0 -4px 20px rgba(0, 0, 0, 0.06)',
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Text"',
          '"Segoe UI"',
          'Roboto',
          'Inter',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
