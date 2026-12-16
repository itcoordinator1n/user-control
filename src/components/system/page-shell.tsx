"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SystemPageShellProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Armazón de página del módulo Sistema: título grande al estilo iOS que, al
 * salir de pantalla, se sustituye por una barra pegajosa compacta bajo el
 * navbar (h-16 → top-16).
 */
export function SystemPageShell({ title, subtitle, actions, children, className }: SystemPageShellProps) {
  const centinela = useRef<HTMLDivElement>(null);
  const [colapsado, setColapsado] = useState(false);

  useEffect(() => {
    const el = centinela.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // rootMargin compensa el navbar fijo: colapsa cuando el título pasa bajo él
    const obs = new IntersectionObserver(
      ([entry]) => setColapsado(!entry.isIntersecting),
      { rootMargin: "-64px 0px 0px 0px", threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div className={cn("relative", className)}>
      {/* Barra compacta: solo visible cuando el título grande ya no se ve */}
      <div
        aria-hidden={!colapsado}
        className={cn(
          "sticky top-16 z-40 h-12 border-b bg-background/95 backdrop-blur transition-opacity duration-150",
          colapsado ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <div className="mx-auto flex h-full w-full max-w-screen-2xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <span className="truncate text-sm font-semibold">{title}</span>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      </div>

      {/* -mt-12 anula la altura de la barra pegajosa para que no deje hueco */}
      <div className="-mt-12 mx-auto w-full max-w-screen-2xl space-y-6 px-4 py-4 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div ref={centinela} className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
        {children}
      </div>
    </div>
  );
}
