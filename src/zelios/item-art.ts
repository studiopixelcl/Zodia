/**
 * Mapa inteligente de ilustraciones de equipo para Zelios.
 * Apunta únicamente a los assets verificados en `public/assets/zelios/items/`
 * (evita cualquier error 404 en producción).
 */

const IMG_ESPADA = "/zodia/assets/zelios/items/espada-fuego.jpg";
const IMG_BACULO = "/zodia/assets/zelios/items/baculo-aire.jpg";
const IMG_DAGAS = "/zodia/assets/zelios/items/dagas-aire.jpg";
const IMG_ORBE = "/zodia/assets/zelios/items/orbe-agua.jpg";
const IMG_ARMADURA = "/zodia/assets/zelios/items/armadura-zodia.jpg";

export function getItemImageUrl(item?: Record<string, unknown> | null): string | null {
  if (!item) return null;
  const rawUrl = typeof item.imageUrl === "string" ? item.imageUrl : "";
  if (
    rawUrl === IMG_ESPADA ||
    rawUrl === IMG_BACULO ||
    rawUrl === IMG_DAGAS ||
    rawUrl === IMG_ORBE ||
    rawUrl === IMG_ARMADURA
  ) {
    return rawUrl;
  }

  const type = String(item.type || "").toLowerCase();
  const name = String(item.name || "").toLowerCase();

  if (type === "armor") return IMG_ARMADURA;
  if (type === "relic") return IMG_ORBE;

  if (name.includes("daga") || name.includes("cuchilla") || name.includes("colmillo")) {
    return IMG_DAGAS;
  }

  if (
    name.includes("báculo") ||
    name.includes("baculo") ||
    name.includes("varita") ||
    name.includes("cetro") ||
    name.includes("bastón")
  ) {
    return IMG_BACULO;
  }
  if (name.includes("orbe") || name.includes("esfera") || name.includes("núcleo")) {
    return IMG_ORBE;
  }

  return IMG_ESPADA;
}
