import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { semapach: { navy: "#0B3B60", water: "#0284C7", sky: "#38BDF8" } } } },
  plugins: [],
} satisfies Config;
