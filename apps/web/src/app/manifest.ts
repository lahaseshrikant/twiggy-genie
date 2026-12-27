import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Twiggy Genie · AI Culinary Concierge",
    short_name: "Twiggy Genie",
    description:
      "Voice & chat food ordering across 120 kitchens with real-time dietary safety guardrails over MCP.",
    start_url: "/",
    display: "standalone",
    background_color: "#FBF7F1",
    theme_color: "#EA580C",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/apple-icon.svg",
        sizes: "180x180",
        type: "image/svg+xml",
      },
    ],
  };
}
