/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },

  /**
   * The console reads its JSON store and the sanctions dataset from `data/`
   * with the filesystem, not through an import, so the serverless tracing step
   * has to be told to carry those files into the deployment.
   */
  outputFileTracingIncludes: {
    "/**": ["./data/**/*"],
  },

  async rewrites() {
    /* The marketing homepage is a static file in public/; the console owns
       the application routes. */
    return [{ source: "/", destination: "/index.html" }];
  },

  async redirects() {
    /* The old automation page is now the console entry point. */
    return [
      {
        source: "/automation.html",
        destination: "/automation",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
