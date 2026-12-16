/** @type {import('next').NextConfig} */
const nextConfig = {
    // The old design is served at auliafarma.co.id/v1 (old-design branch only).
    basePath: "/v1",
    output: "standalone",
    images: {
        remotePatterns: [
            {
                protocol: "https",
                hostname: "**.googleusercontent.com",
            },
        ],
    },
    experimental: {
        // ppr: true,
        // dynamicIO: true,
    },
    reactCompiler: true,
}

module.exports = nextConfig
