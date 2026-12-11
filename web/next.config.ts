export default {
  experimental: { proxyTimeout: 120_000 },
  rewrites: async () => [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://server:4000"}/:path*` }],
};
