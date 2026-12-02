import type { NextConfig } from "next";

// The CRM is a logged-in admin app: every page is personal and changes often,
// so pages render on each request (Cache Components is left off on purpose).
const nextConfig: NextConfig = {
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
