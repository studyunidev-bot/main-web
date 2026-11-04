/** @type {import("next").NextConfig} */
const nextConfig = {
  ...(process.env.WEBB_DEV_DIST_DIR ? { distDir: process.env.WEBB_DEV_DIST_DIR } : {}),
  compress: true,
  allowedDevOrigins: ["127.0.0.1", "localhost", "192.168.1.22", "192.168.1.*"],
  async rewrites() {
    return [
      { source: "/student/search", destination: "/gatpat/student/search" },
      { source: "/student/search/:identifier", destination: "/gatpat/student/search/:identifier" },
      { source: "/student/applications", destination: "/gatpat/student/applications" },
    ];
  },
};

export default nextConfig;
