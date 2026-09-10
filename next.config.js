/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Keep isolated local demos and browser checks independent of regular dev.
  distDir: process.env.NODE_ENV === "development" && process.env.LOCAL_DEV_MODE === "browser"
    ? ".next-local-browser"
    : process.env.NODE_ENV === "development" && process.env.LOCAL_DEV_MODE === "demo"
      ? ".next-local-demo"
      : ".next",
  serverExternalPackages: ["better-sqlite3"],
  // The Node MySQL driver reads its CA from the runtime filesystem.
  outputFileTracingIncludes: { "/api/**/*": ["./prisma/certs/*.pem"] },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};

module.exports = nextConfig;
