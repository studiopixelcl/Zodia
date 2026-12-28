"use client";

import React from "react";

export type ZodiaElement = "Fuego" | "Tierra" | "Aire" | "Agua";

export const ELEMENT_IMAGE_MAP: Record<ZodiaElement, string> = {
  Fuego: "/zodia/assets/elements/fuego.jpg",
  Tierra: "/zodia/assets/elements/tierra.jpg",
  Aire: "/zodia/assets/elements/aire.jpg",
  Agua: "/zodia/assets/elements/agua.jpg",
};

interface ElementIconProps {
  element: string;
  size?: number;
  className?: string;
  alt?: string;
}

export function ElementIcon({
  element,
  size = 18,
  className = "",
  alt,
}: ElementIconProps) {
  const key: ZodiaElement =
    element === "Fuego" || element === "Tierra" || element === "Aire" || element === "Agua"
      ? element
      : "Aire";
  const src = ELEMENT_IMAGE_MAP[key];

  return (
    <img
      src={src}
      alt={alt ?? key}
      width={size}
      height={size}
      className={`inline-block shrink-0 rounded-full object-cover ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}
