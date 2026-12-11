export default {
  experimental: { proxyTimeout: 120_000 },
  rewrites: async () => [{
    source: "/api/:path*",
    destination: `${process.env.API_URL ?? "https://server-production-842785a3.up.railway.app"}/:path*`,
  }],
};
