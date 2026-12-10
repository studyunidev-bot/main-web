const gatpatAdminSections = ["dashboard", "checkin", "students", "enrollments", "imports", "forfeit-requests", "settings", "users", "manual"];
const gatpatLegacyAdminAliases = {
  "manage-students": "students",
  "upload-students": "imports",
  "rights-management": "forfeit-requests",
  "schedule-settings": "settings",
};
const buildVpsStandalone = process.env.STUDYUNITH_BUILD_STANDALONE === "1";

/** @type {import("next").NextConfig} */
const nextConfig = {
  ...(process.env.NODE_ENV === "development" && process.env.WEBB_DEV_DIST_DIR
    ? { distDir: process.env.WEBB_DEV_DIST_DIR }
    : {}),
  ...(buildVpsStandalone ? {
    output: "standalone",
    outputFileTracingIncludes: {
      "/*": [
        "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
        "./node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
        "./node_modules/@napi-rs/canvas/**/*",
        "./node_modules/@napi-rs/canvas-linux-x64-gnu/**/*",
      ],
    },
  } : {}),
  compress: true,
  // PDF.js loads its worker relative to the module and ExcelJS loads optional server integrations.
  serverExternalPackages: ["pdfjs-dist", "exceljs"],
  allowedDevOrigins: [
    "127.0.0.1",
    "localhost",
    "192.168.1.22",
    "192.168.1.*",
    "demo.thaibusinessmate.com",
    "*.thaibusinessmate.com",
    "*.trycloudflare.com",
  ],
  async redirects() {
    const legacyHosts = (process.env.GATPATA_LEGACY_HOSTS ?? "studyunith.com,www.studyunith.com")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean)
      .map((host) => host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!legacyHosts.length) return [];

    const host = { type: "host", value: `(?:${legacyHosts.join("|")})` };
    const aliases = Object.entries(gatpatLegacyAdminAliases);
    return [
      { source: "/", destination: "/student/search", has: [host], permanent: false },
      { source: "/admin", destination: "/gatpat/admin/dashboard", has: [host], permanent: false },
      { source: `/admin/:section(${gatpatAdminSections.join("|")})`, destination: "/gatpat/admin/:section", has: [host], permanent: false },
      ...aliases.map(([legacy, section]) => ({
        source: `/admin/${legacy}`,
        destination: `/gatpat/admin/${section}`,
        has: [host],
        permanent: false,
      })),
      { source: "/student/exam/:id", destination: "/gatpat/student/applications/:id", has: [host], permanent: false },
      ...[...gatpatAdminSections.map((section) => [section, section]), ...aliases].map(([legacy, section]) => ({
        source: "/login",
        destination: `/auth/sign-in?callbackUrl=/gatpat/admin/${section}`,
        has: [host, { type: "query", key: "from", value: `/admin/${legacy}` }],
        permanent: false,
      })),
      { source: "/login", destination: "/auth/sign-in?callbackUrl=/gatpat/admin/dashboard", has: [host], permanent: false },
    ];
  },
  async rewrites() {
    return [
      { source: "/student/search", destination: "/gatpat/student/search" },
      { source: "/student/search/:identifier", destination: "/gatpat/student/search/:identifier" },
      { source: "/student/applications", destination: "/gatpat/student/applications" },
    ];
  },
};

export default nextConfig;
