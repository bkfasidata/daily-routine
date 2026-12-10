import type { MetadataRoute } from "next";
import { asset } from "@/lib/base-path";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LifeUp – Daily Routine & Personal Growth",
    short_name: "LifeUp",
    description: "Lịch trình, thói quen, XP và phát triển bản thân",
    start_url: asset("/"),
    scope: asset("/"),
    display: "standalone",
    background_color: "#0b0b10",
    theme_color: "#4e8a59",
    orientation: "any",
    icons: [
      { src: asset("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png" },
      { src: asset("/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
