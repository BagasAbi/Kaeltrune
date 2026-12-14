import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cafe: {
          50: "#fdf8f3",
          100: "#f9ede0",
          200: "#f2d8bd",
          300: "#e8bc91",
          400: "#dc9760",
          500: "#d27a3d",
          600: "#c36232",
          700: "#a24c2b",
          800: "#833e29",
          900: "#6b3525",
          950: "#391911",
        },
      },
    },
  },
  plugins: [],
};

export default config;
