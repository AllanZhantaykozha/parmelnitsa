import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Две точки входа: сайт для гостей (/) и админ-панель (/admin/)
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: { site: "index.html", admin: "admin/index.html" }
    }
  },
  server: {
    proxy: { "/api": "http://localhost:3000", "/uploads": "http://localhost:3000" }
  }
});
