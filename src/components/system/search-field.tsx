"use client";

import { useEffect, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { useDebouncedCallback } from "use-debounce";
import { cn } from "@/lib/utils";

/**
 * Normaliza texto para búsqueda local: sin diacríticos, minúsculas y sin
 * espacios ni guiones (para que "9999-9999" y "9999 9999" coincidan).
 */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s\-]+/g, "");
}

export interface SearchScope {
  value: string;
  label: string;
}

export interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  scopes?: SearchScope[];
  scope?: string;
  onScopeChange?: (scope: string) => void;
  loading?: boolean;
  autoFocus?: boolean;
  /** Retardo del debounce en ms (250 por defecto). */
  delay?: number;
  className?: string;
}

export function SearchField({
  value, onChange, placeholder = "Buscar…", scopes, scope, onScopeChange,
  loading = false, autoFocus = false, delay = 250, className,
}: SearchFieldProps) {
  // Estado local para escribir fluido; `onChange` se emite con debounce.
  const [texto, setTexto] = useState(value);
  useEffect(() => { setTexto(value); }, [value]);

  const emitir = useDebouncedCallback((v: string) => onChange(v), delay);

  const limpiar = () => {
    setTexto("");
    emitir.cancel();
    onChange("");
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoFocus={autoFocus}
          value={texto}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(e) => { setTexto(e.target.value); emitir(e.target.value); }}
          onKeyDown={(e) => { if (e.key === "Escape" && texto) limpiar(); }}
          className={cn(
            "h-11 w-full rounded-lg border border-input bg-background pl-9 pr-10 text-base shadow-sm md:h-10 md:text-sm",
            "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            // Quitamos la X nativa de WebKit: ponemos la nuestra
            "[&::-webkit-search-cancel-button]:appearance-none",
          )}
        />
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">
          {loading ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin text-muted-foreground" aria-label="Buscando" />
          ) : texto ? (
            <button
              type="button"
              onClick={limpiar}
              aria-label="Limpiar búsqueda"
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {scopes && scopes.length > 0 && (
        <div
          role="radiogroup"
          aria-label="Buscar en"
          className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        >
          {scopes.map((s) => {
            const activo = s.value === scope;
            return (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={activo}
                onClick={() => onScopeChange?.(s.value)}
                className={cn(
                  "h-8 shrink-0 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  activo
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
