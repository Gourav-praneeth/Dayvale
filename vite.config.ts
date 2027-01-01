import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  envDir: process.env.VITE_NEON_AUTH_URL === "" ? false : undefined,
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Dayvale Planner",
        short_name: "Dayvale",
        start_url: "/",
        display: "standalone",
        theme_color: "#244862",
        background_color: "#f6f7fa",
        icons: [{ src: "/mark.svg", sizes: "any", type: "image/svg+xml" }],
      },
      workbox: { globPatterns: ["**/*.{html,js,css,woff2,svg}"] },
    }),
  ],
});
