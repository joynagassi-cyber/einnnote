import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      /* En test, un écran découpé se charge tout de suite : le découpage ne
         doit pas changer ce que les tests lisent dans le DOM.
         Cette entrée DOIT précéder « @ » : les alias sont essayés dans
         l’ordre, et « @ » capterait « @/lib/lazyPage » d’abord. */
      "@/lib/lazyPage": path.resolve(__dirname, "./src/test/lazyPage.eager.tsx"),
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
