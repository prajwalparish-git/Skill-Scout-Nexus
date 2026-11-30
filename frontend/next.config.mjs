import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // This folder is the project root: a lockfile higher up (a home folder's stray
  // package-lock.json) must not be taken for it.
  turbopack: { root: dirname(fileURLToPath(import.meta.url)) },
};

export default nextConfig;
