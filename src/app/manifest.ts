import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LifeUp – Daily Routine & Personal Growth",
    short_name: "LifeUp",
    description: "Lịch trình, thói quen, XP và phát triển bản thân",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0b10",
    theme_color: "#5b5bf0",
    orientation: "any",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
