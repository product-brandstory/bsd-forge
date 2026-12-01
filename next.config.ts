import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@cursor/sdk"],
  // Dev: allow both localhost and 127.0.0.1 so login/HMR work either way
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  experimental: {
    // Allow large image attachments in chat payloads
    proxyClientMaxBodySize: "512mb",
    serverActions: {
      bodySizeLimit: "512mb",
    },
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
