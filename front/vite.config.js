import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  const target = (name, port) => ({
    target: env[name] || `http://127.0.0.1:${port}`,
    changeOrigin: true,
  });
  return {
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        "/api/produits": target("VITE_PRODUITS_URL", 3003),
        "/api/cooperative": target("VITE_PRODUITS_URL", 3003),
        "/api/demo": target("VITE_PRODUITS_URL", 3003),
        "/api/stock": target("VITE_STOCK_URL", 3002),
        "/api/paiements": target("VITE_PAIEMENT_URL", 3001),
        "/api/commandes": target("VITE_COMMANDES_URL", 3004),
      },
    },
    build: { outDir: "dist" },
  };
});
