import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs", "bcryptjs"],
  async redirects() {
    return [
      { source: "/checks", destination: "/reconciliation", permanent: false },
      { source: "/issues", destination: "/exceptions", permanent: false },
      { source: "/data", destination: "/masters", permanent: false },
      { source: "/settings", destination: "/connector", permanent: false },
      { source: "/inventory", destination: "/reconciliation", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
