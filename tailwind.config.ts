import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Light gray-white theme
        canvas: "#eef1f5",
        surface: "#ffffff",
        surface2: "#f4f6f9",
        borderc: "#dbe1ea",
        ink: "#1f2937",
        muted: "#6b7280",
        accent: "#475569",
      },
      fontFamily: {
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
