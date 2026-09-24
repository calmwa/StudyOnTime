/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Keep isolated local demos and browser checks independent of regular dev.
  distDir: process.env.NODE_ENV === "development" && process.env.LOCAL_DEV_MODE === "browser"
    ? (process.env.LOCAL_BROWSER_PORT ? `.next-local-browser-${process.env.LOCAL_BROWSER_PORT}` : ".next-local-browser")
    : process.env.NODE_ENV === "development" && process.env.LOCAL_DEV_MODE === "demo"
      ? ".next-local-demo"
      : ".next",
  serverExternalPackages: ["better-sqlite3", "pdfjs-dist"],
  // The Node MySQL driver reads its CA from the runtime filesystem.
  outputFileTracingIncludes: { "/api/**/*": ["./prisma/certs/*.pem", "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs", "./node_modules/pdfjs-dist/build/pdf.worker.min.mjs"] },
  async headers() {
    return [{ source: "/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] }, {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};

module.exports = nextConfig;
