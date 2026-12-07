/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow the maplibre-gl package (which uses WebGL and browser APIs) to
  // remain a client-only bundle — do not try to SSR it.
  experimental: {
    serverComponentsExternalPackages: [],
  },
};

module.exports = nextConfig;
