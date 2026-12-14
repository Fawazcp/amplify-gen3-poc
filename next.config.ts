import type { NextConfig } from "next";

// Amplify sets AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY:
// `aws amplifygen3 local run` sets them for the local backend, and each deployment
// sets them for its environment's backend branch. Both are safe in browser code;
// access is enforced by grants and row-level security in Postgres.
// Never expose a key that bypasses RLS here.
const nextConfig: NextConfig = {
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL,
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  },
};

export default nextConfig;
