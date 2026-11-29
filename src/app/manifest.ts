import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Escala Certa · Escala 5x2",
    short_name: "Escala Certa",
    description: "Gestão de jornada com clareza e confiança: escala 5x2, folgas, rodízios e feriados do seu time.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F7FB",
    theme_color: "#0B1F44",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
