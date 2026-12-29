import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { ink: "#18211d", lime: "#c8f169", canvas: "#f5f6f1" } } },
  plugins: [],
};
export default config;
