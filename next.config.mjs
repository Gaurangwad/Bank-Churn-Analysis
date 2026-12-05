/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Model + score artifacts are read from disk at request time; make sure they
  // ship with the server functions that need them.
  outputFileTracingIncludes: {
    "/api/predict": ["./src/data/model.json"],
    "/customers": ["./src/data/scores.json"],
    "/customers/[id]": ["./src/data/scores.json", "./src/data/model.json"],
    "/methodology": ["./sql/*.sql"],
  },
};
export default nextConfig;
