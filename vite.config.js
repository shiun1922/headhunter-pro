import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: { outDir: "dist" },
  server: {
    proxy: {
      // 本地開發時，把 /api 代理到 vercel dev（port 3000）
      "/api": { target: "http://localhost:3000", changeOrigin: true },
    },
  },
});
