import type { NextConfig } from "next";

// Ordenex es una aplicación interna con sesión en todas sus pantallas:
// se usa el modelo de renderizado dinámico clásico (sin Cache Components).
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      // Permite subir el logo de la empresa (máx. 2 MB).
      bodySizeLimit: "3mb",
    },
  },
  poweredByHeader: false,
};

export default nextConfig;
