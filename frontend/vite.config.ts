import path from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendTarget = env.VITE_PROXY_TARGET || "http://localhost:3000";

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      port: 5173,
      proxy: {
        "/auth": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/users": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/agencies": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/orders": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/info": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/packages": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/pipeline-stages": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/memberships": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/automations": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/hooks": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/tags": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/email-templates": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/email-domains": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/tracking": {
          target: backendTarget,
          changeOrigin: true,
          // La ruta pública del SPA (/tracking, /tracking/:code, /tracking?envio_id=…)
          // comparte prefijo con la API pública de rastreo (GET /tracking/:code).
          // Las navegaciones del navegador (Accept: text/html) se sirven desde el
          // SPA; solo las peticiones de datos (fetch, Accept */*) van al backend.
          bypass: (req) =>
            req.headers.accept?.includes("text/html")
              ? "/index.html"
              : undefined,
        },
        "/ai": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/payments": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/audit": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/client-notes": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/notifications": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/config": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/roles": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/uploads": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/smart-lists": {
          target: backendTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
