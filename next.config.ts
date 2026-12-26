import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The server has 512 MB. Resizing photos with sharp inside the main process took it past that and
  // restarted the site, so photos are resized one at a time in a small separate worker instead.
  cacheMaxMemorySize: 16 * 1024 * 1024,
  experimental: { imgOptSafeMode: true, imgOptConcurrency: 1 },
  images: {
    // Listing photos are served from Supabase Storage (public bucket only).
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/listing-photos/**" }],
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
