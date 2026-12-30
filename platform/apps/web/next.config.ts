const origin = process.env.LENDING_API_ORIGIN;
if (process.env.VERCEL && (!origin || new URL(origin).protocol !== "https:"))
  throw new Error("HTTPS API origin required");
export default {
  env: {
    NEXT_PUBLIC_LENDING_CLOUD: process.env.VERCEL
      ? "1"
      : process.env.NEXT_PUBLIC_LENDING_CLOUD || "0",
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
