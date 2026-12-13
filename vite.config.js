import { readFileSync } from "node:fs";
import base44 from "@base44/vite-plugin";
import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Every runtime dependency is bundled at startup, for the browser and the SSR worker: one first imported
// mid-session makes Vite re-bundle, and a page rendered meanwhile on the server loads a second React.
// Not listed: React itself, the TanStack Start/Router framework (its plugin bundles it) and build-time plugins.
const NOT_PREBUNDLED = new Set([
  "react",
  "react-dom",
  "@base44/vite-plugin",
  "@tanstack/react-start",
  "@tanstack/react-router",
  "@tanstack/react-router-ssr-query",
  "tailwindcss-animate",
]);
const { dependencies } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
// The SDK's realtime transports: not direct dependencies, but app code importing one would otherwise be a new one.
const SDK_TRANSPORTS = ["partysocket", "socket.io-client"];
const PREBUNDLE = [...Object.keys(dependencies).filter((name) => !NOT_PREBUNDLED.has(name)), ...SDK_TRANSPORTS];
// In dev the browser otherwise fetches the router as ~100 separate files after the load event, delaying hydration
// by seconds behind the preview proxy. Browser only, and every browser entry point of the router, so one copy loads
// (templates/tests/tanstack-dev-router checks it).
const BROWSER_PREBUNDLE = [
  "@tanstack/react-router",
  "@tanstack/react-router/ssr/client",
  "@tanstack/router-core",
  "@tanstack/router-core/isServer",
  "@tanstack/router-core/ssr/client",
  "@tanstack/router-core/scroll-restoration-script",
  "@tanstack/history",
  "@tanstack/start-fn-stubs",
  "seroval",
  "seroval-plugins/web",
  "cookie-es",
];

export default defineConfig(({ command, mode }) => ({
  // ADB reverse connects to the IPv4 loopback on Windows.
  server: {
    host: "127.0.0.1", port: 5173, strictPort: true,
    fs: {deny:[".env",".env.*","*.{crt,pem}","**/.git/**","**/bridge.json","**/config.h"]},
    watch: {ignored:["**/.venv/**"]},
  },
  optimizeDeps: { include: [...PREBUNDLE, ...BROWSER_PREBUNDLE] },
  environments: {
    ssr: {
      optimizeDeps: { include: PREBUNDLE },
      // Source maps for the Worker only, never served: they let Base44 point an error's stack at the app's own
      // files. Without the sources, so the app's code isn't copied into them. The browser build gets none.
      build: { sourcemap: true, rolldownOptions: { output: { sourcemapExcludeSources: true } } },
    },
  },
  plugins: [
    base44({
      hmrNotifier: true,
      navigationNotifier: true,
      analyticsTracker: true,
      visualEditAgent: true,
    }),
    // No inspector: a restarted dev server would race the old one for port 9229 and crash.
    cloudflare({
      // The local Base44 CLI has no service role for TanStack server functions.
      config:
        command === "serve"
          ? {
              d1_databases: [
                {
                  binding: "FANVAULT_LOCAL",
                  database_name: "fanvault-local",
                  database_id:
                    mode === "test"
                      ? "00000000-0000-4000-8000-000000000055"
                      : "00000000-0000-4000-8000-000000000044",
                },
              ],
            }
          : undefined,
      viteEnvironment: { name: "ssr" },
      inspectorPort: false,
    }),
    tanstackStart({ srcDirectory: "src", dev: { ssrStyles: { enabled: false } } }),
    react(),
    // Cloudflare includes local preview credentials by default. Hosted deployments
    // must use the environment's own Base44 secrets.
    {
      name: "fanvault-exclude-local-secrets",
      apply: "build",
      enforce: "post",
      generateBundle: {
        order: "post",
        handler(_, bundle) {
          delete bundle[".dev.vars"];
        },
      },
    },
  ],
}));
