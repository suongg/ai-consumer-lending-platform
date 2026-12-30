const origin = process.env.LENDING_API_ORIGIN;
if (process.env.VERCEL && (!origin || new URL(origin).protocol !== "https:"))
  throw new Error("HTTPS API origin required");
export default {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/demo/:path*", destination: "/login", permanent: false },
    ];
  },
  devIndicators: false,
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: (origin || "http://127.0.0.1:8000") + "/api/v1/:path*",
      },
    ];
  },
};
