import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old page addresses from before the sidebar regrouping. Query strings carry over.
  async redirects() {
    return [
      { source: "/employees", destination: "/people", permanent: false },
      { source: "/leave", destination: "/attendance?tab=leave", permanent: false },
      { source: "/calendar", destination: "/attendance?tab=calendar", permanent: false },
      { source: "/configuration", destination: "/settings", permanent: false },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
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
