import type { Metadata, Viewport } from "next";
import "@/src/styles/arena.css";

export const metadata: Metadata = {
  title: "Zodia Arena — Trama Astral",
  description:
    "Arena táctica 7x7 minimalista para TikTok Live y OBS con los signos Leo, Capricornio, Géminis y Piscis.",
};

export const viewport: Viewport = {
  themeColor: "#05070b",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function ArenaLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className="arena-scope">{children}</div>;
}
