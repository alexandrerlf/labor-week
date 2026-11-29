import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Escala Certa · Escala 5x2",
    short_name: "Escala Certa",
    description: "Escala 5x2 do seu time, de acordo com a nova regra (EC 141/2026).",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f7fb",
    theme_color: "#0b1b33",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
