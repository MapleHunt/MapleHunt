/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    // Team packages are used straight from source (same as pnpm's workspace link).
    alias: [
      { find: "@maplehunt/shared", replacement: here("../packages/shared/src/index.ts") },
      { find: "@maplehunt/geo", replacement: here("../packages/geo/src/index.ts") },
      { find: "@maplehunt/radio", replacement: here("../packages/radio/src/index.ts") },
      // @meshtastic/core imports these Node modules; see packages/radio/browser-shims.
      { find: /^os$/, replacement: here("../packages/radio/browser-shims/os.ts") },
      { find: /^path$/, replacement: here("../packages/radio/browser-shims/path.ts") },
      { find: /^util$/, replacement: here("../packages/radio/browser-shims/util.ts") },
    ],
    // @maplehunt/geo imports Turf; resolve it from this app's node_modules.
    dedupe: ["@turf/boolean-point-in-polygon", "@turf/distance"],
  },
  server: {
    fs: { allow: [".."] },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png", "icons/favicon-32.png"],
      manifest: {
        id: "/",
        name: "MapleHunt",
        short_name: "MapleHunt",
        description: "Offline maps, party radio, 5 km alerts and harvest log for Ontario hunters",
        theme_color: "#f4f3ee",
        background_color: "#f4f3ee",
        display: "standalone",
        display_override: ["standalone"],
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        categories: ["navigation", "sports", "utilities"],
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "icons/icon-monochrome-512.png", sizes: "512x512", type: "image/png", purpose: "monochrome" },
        ],
        // Long-press the app icon (Galaxy / Pixel home screen) for these.
        shortcuts: [
          { name: "Log harvest", short_name: "Log", url: "/log", icons: [{ src: "icons/shortcut-96.png", sizes: "96x96", type: "image/png" }] },
          { name: "Party & radio", short_name: "Party", url: "/party", icons: [{ src: "icons/shortcut-96.png", sizes: "96x96", type: "image/png" }] },
          { name: "Map", short_name: "Map", url: "/map", icons: [{ src: "icons/shortcut-96.png", sizes: "96x96", type: "image/png" }] },
        ],
      },
      workbox: {
        // App shell, fonts, icons, map labels/sprites are precached so the app opens with no signal.
        globPatterns: ["**/*.{js,css,html,svg,png,jpg,woff,woff2,pbf,json}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: "/index.html",
        runtimeCaching: [
          {
            // Map tiles viewed (or saved with "Save area offline") stay available without signal.
            urlPattern: ({ url }) => url.hostname === "api.protomaps.com",
            handler: "CacheFirst",
            options: {
              cacheName: "map-tiles",
              expiration: { maxEntries: 6000, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Terrain shading tiles: kept like the map tiles so hills still show offline in places you've been.
            urlPattern: ({ url }) => url.hostname === "s3.amazonaws.com" && url.pathname.startsWith("/elevation-tiles-prod/"),
            handler: "CacheFirst",
            options: {
              cacheName: "terrain-tiles",
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.endsWith(".pmtiles"),
            handler: "CacheFirst",
            // The map reads the pack with Range requests (206), which the Cache API can't store.
            // "Save area offline" stores the whole file once (200, see map/offlineArea.ts);
            // rangeRequests then answers each 206 read from that copy, so the pack works offline.
            options: {
              cacheName: "map-packs",
              cacheableResponse: { statuses: [200] },
              rangeRequests: true,
              matchOptions: { ignoreVary: true },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
    // Tests must never reach the real Supabase project from frontend/.env.
    env: { VITE_SUPABASE_URL: "", VITE_SUPABASE_ANON_KEY: "", VITE_PROTOMAPS_KEY: "test-key", VITE_MAP_PACK_URL: "" },
    // Node 25+ has its own localStorage, which hides jsdom's and is undefined in tests: turn it off there.
    poolOptions: {
      forks: { execArgv: Number(process.versions.node.split(".")[0]) >= 25 ? ["--no-experimental-webstorage"] : [] },
    },
  },
});
