import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 静的サイトとして出力（Vercel / Netlify / GitHub Pages などにそのまま置ける）
export default defineConfig({
  plugins: [react()],
  // GitHub Pages のサブパス配信にも対応できるよう相対パスで出力
  base: "./",
  server: { port: 5173, open: true },
  build: { outDir: "dist" },
});
