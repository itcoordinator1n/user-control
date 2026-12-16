"use client";

import { cn } from "@/lib/utils";
import { colorPorArea, iniciales } from "../_lib/colores";

export interface AvatarUsuarioProps {
  nombre: string;
  area?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const TAMANO = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-16 w-16 text-xl",
} as const;

/** Avatar de iniciales con color determinista por área. */
export function AvatarUsuario({ nombre, area, size = "md", className }: AvatarUsuarioProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-wide",
        TAMANO[size],
        colorPorArea(area),
        className,
      )}
    >
      {iniciales(nombre)}
    </span>
  );
}
