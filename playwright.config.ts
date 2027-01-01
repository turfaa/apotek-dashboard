import { defineConfig } from "@playwright/test"

// Browser tests against the stub API (scripts/stub-api), with a minted
// session per role (e2e/sessions.ts). Build first: npm run build, with
// VMEDIS_PROXY_URL, HRIS_PROXY_URL and MCP_INTERNAL_URL pointing at the stub.
const PORT = 3100
export const AUTH_SECRET = "e2e-secret-e2e-secret-e2e-secret-e2e"

const backends = {
    VMEDIS_PROXY_URL: "http://127.0.0.1:4010/vmedis/api",
    HRIS_PROXY_URL: "http://127.0.0.1:4010/hris/api",
    // apotek-mcp's internal API, for the Asisten AI pages.
    MCP_INTERNAL_URL: "http://127.0.0.1:4010/mcp",
    MCP_INTERNAL_SECRET: "stub",
}

export default defineConfig({
    testDir: "e2e",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [["github"], ["list"]] : "list",
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        // CI installs Playwright's Chromium; locally the installed Chrome.
        channel: process.env.CI ? undefined : "chrome",
        trace: "retain-on-failure",
    },
    webServer: [
        {
            command: "node scripts/stub-api/server.mjs",
            url: "http://127.0.0.1:4010/vmedis/api/v1/drugs",
            // CI starts it before the build.
            reuseExistingServer: true,
        },
        {
            command: `npx next start -p ${PORT}`,
            url: `http://127.0.0.1:${PORT}/health`,
            reuseExistingServer: !process.env.CI,
            env: {
                ...backends,
                AUTH_SECRET,
                AUTH_TRUST_HOST: "true",
                AUTH_GOOGLE_ID: "e2e",
                AUTH_GOOGLE_SECRET: "e2e",
            },
        },
    ],
})
