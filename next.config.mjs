/** @type {import("next").NextConfig} */
const nextConfig = {
  ...(process.env.NODE_ENV === "development" && process.env.WEBB_DEV_DIST_DIR
    ? { distDir: process.env.WEBB_DEV_DIST_DIR }
    : {}),
  compress: true,
  // The server PDF parser loads its worker relative to the installed PDF.js module.
  serverExternalPackages: ["pdfjs-dist"],
  allowedDevOrigins: [
    "127.0.0.1",
    "localhost",
    "192.168.1.22",
    "192.168.1.*",
    "demo.thaibusinessmate.com",
    "*.thaibusinessmate.com",
    "*.trycloudflare.com",
  ],
  async rewrites() {
    return [
      { source: "/student/search", destination: "/gatpat/student/search" },
      { source: "/student/search/:identifier", destination: "/gatpat/student/search/:identifier" },
      { source: "/student/applications", destination: "/gatpat/student/applications" },
    ];
  },
};

export default nextConfig;
