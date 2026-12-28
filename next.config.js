/** @type {import('next').NextConfig} */
const nextConfig = {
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
    // Asisten AI pages connect assistants and end connections: no other site
    // may frame them (clickjacking the Hubungkan button).
    headers() {
        const noFraming = [
            { key: "X-Frame-Options", value: "DENY" },
            { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
            { key: "Referrer-Policy", value: "no-referrer" },
        ]
        return [
            { source: "/assistant", headers: noFraming },
            { source: "/assistant/:path*", headers: noFraming },
        ]
    },
}

module.exports = nextConfig
