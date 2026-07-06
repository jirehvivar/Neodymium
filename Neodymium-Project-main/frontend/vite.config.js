import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev server proxies /api to the Django server so both run side by side:
//   python manage.py runserver   (port 8000)
//   npm run dev                  (port 5173)
export default defineConfig({
  // Relative asset paths so the build works from any subpath,
  // e.g. https://jirehvivar.github.io/Neodymium/
  base: "./",
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
});
