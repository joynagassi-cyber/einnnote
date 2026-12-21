import { defineConfig } from "vite";
import dyadComponentTagger from "@dyad-sh/react-vite-component-tagger";
import react from "@vitejs/plugin-react-swc";
import path from "node:path";

/**
 * Retire la balise CSP du document **en développement**.
 *
 * La politique pose `script-src 'self'` avec les seules empreintes des deux
 * scripts en ligne du document (thème + squelette). En développement, Vite
 * injecte un troisième script en ligne — le préambule de React Refresh — dont
 * l’empreinte n’existe pas : la CSP bloquerait le rechargement à chaud.
 *
 * On la garde donc pour la production uniquement, là où elle protège
 * réellement le document livré.
 */
const cspEnProductionSeulement = {
  name: "einnote-csp-production",
  apply: "serve" as const,
  transformIndexHtml(html: string) {
    return html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>\s*/g, "\n    ");
  },
};

export default defineConfig(() => ({
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: false,
    allowedHosts: true,
  },
  plugins: [cspEnProductionSeulement, dyadComponentTagger(), react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  css: {
    modules: {
      localsConvention: "camelCase" as const,
    },
  },
}));
