import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import pkg from "./package.json";

/** Commit do build: na Vercel vem da variável do sistema; localmente, do git (se houver). */
function buildCommit(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "local";
  }
}

const nextConfig: NextConfig = {
  // Versão mostrada no app e enviada junto com os relatos de problema
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version,
    NEXT_PUBLIC_APP_COMMIT: buildCommit(),
    NEXT_PUBLIC_APP_BUILT_AT: new Date().toISOString(),
    NEXT_PUBLIC_APP_ENV: process.env.VERCEL_ENV ?? "local",
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
