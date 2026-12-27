import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const API_BASE = (
  process.env.API_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:4000"
).replace(/\/$/, "");

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@twiggy/shared"],
  serverExternalPackages: ["@modelcontextprotocol/sdk"],
  env: {
    NEXT_PUBLIC_API_URL: API_BASE,
  },
  async rewrites() {
    return {
      // Runs only after Next.js own pages & /api/chat route are checked
      fallback: [
        { source: "/mcp", destination: `${API_BASE}/mcp` },
        { source: "/healthz", destination: `${API_BASE}/healthz` },
        { source: "/api/:path*", destination: `${API_BASE}/api/:path*` },
      ],
    };
  },
};

export default nextConfig;