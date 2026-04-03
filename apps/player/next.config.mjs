/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@playkit/auth", "@playkit/ui", "@playkit/common"],
}

export default nextConfig
