/**
 * Configures React, Tailwind, and the @ import alias used by the frontend build.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  // The API accepts credentialed requests from this exact development origin.
  // Never silently switch to 5174 when another dev server is running.
  server: { port: 5173, strictPort: true },
  resolve: {
    alias: {
      "@": path.resolve(path.dirname(fileURLToPath(import.meta.url)), "src"),
    },
  },
  plugins: [react(), tailwindcss()],
});
