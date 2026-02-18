/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@playkit/db", "@playkit/auth", "@playkit/ui", "@playkit/common"],
}

export default nextConfig
