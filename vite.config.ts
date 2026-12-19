import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { sitemapPlugin } from "./scripts/sitemap-plugin";

// https://vitejs.dev/config/
export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    // `npm run dev` talks to `wrangler dev` (port 8787) for sign-in, sync and the Claude connector.
    proxy: { "/api": "http://localhost:8787", "/authorize": "http://localhost:8787" },
  },
  plugins: [react(), sitemapPlugin()],
  ssgOptions: {
    // Render the not-found page to 404.html so Cloudflare can serve real 404s.
    includedRoutes: (paths: string[]) => [...paths, "/404"],
  },
  worker: {
    format: "es",
  },
  optimizeDeps: {
    exclude: ["@jsquash/jpeg", "@jsquash/webp", "@jsquash/avif", "@jsquash/oxipng", "@ffmpeg/ffmpeg", "@ffmpeg/util"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
}));
