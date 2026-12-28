import type { Metadata, Viewport } from "next";
import "@/src/styles/arena.css";

export const metadata: Metadata = {
  title: "Zelios — Crónicas Tácticas",
  description:
    "RPG táctico 7x7 que fusiona el combate de Zodia Arena con los héroes, equipo, habilidades y mascotas de Chronicles of the Zodia.",
};

export const viewport: Viewport = {
  themeColor: "#030712",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function ZeliosLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className="arena-scope h-[100dvh] w-screen overflow-hidden bg-[#030712]">{children}</div>;
}
