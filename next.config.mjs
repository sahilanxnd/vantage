/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // PGlite ships WebAssembly and resolves its own asset paths at runtime.
  // Bundling it breaks those lookups, so load it from node_modules instead.
  serverExternalPackages: ["@electric-sql/pglite"],
};
export default nextConfig;
