"use client";

import { Fragment, useMemo } from "react";
import { StatusBadge } from "@/components/system";
import { cn } from "@/lib/utils";
import type { Catalogo, Matriz } from "../_lib/roles.api";

export interface MatrizRolesProps {
  matriz: Matriz;
  catalogo: Catalogo;
  /** Clic en la cabecera de un rol → abrir su detalle. */
  onSeleccionarRol?: (id: number) => void;
  className?: string;
}

/**
 * Matriz roles × permisos de solo lectura (xl). Permisos en filas agrupadas
 * por categoría, roles en columnas, punto en la celda cuando el rol lo tiene.
 * Cabecera y primera columna pegajosas.
 */
export function MatrizRoles({ matriz, catalogo, onSeleccionarRol, className }: MatrizRolesProps) {
  // Set por rol para consultar celdas en O(1)
  const celdas = useMemo(() => {
    const m = new Map<number, Set<number>>();
    for (const [rolId, ids] of Object.entries(matriz.cells)) m.set(Number(rolId), new Set(ids));
    return m;
  }, [matriz.cells]);

  // Permisos con nombre (catálogo) agrupados por categoría; los que no tengan categoría van a "Otros"
  const grupos = useMemo(() => {
    const porCategoria = new Map<number, typeof catalogo.permissions>();
    for (const p of catalogo.permissions) porCategoria.set(p.categoryId, [...(porCategoria.get(p.categoryId) ?? []), p]);
    const conocidas = new Set(catalogo.categories.map((c) => c.id));
    const lista = catalogo.categories
      .map((c) => ({ ...c, permisos: porCategoria.get(c.id) ?? [] }))
      .filter((c) => c.permisos.length > 0);
    const sueltos = [...porCategoria.entries()].filter(([id]) => !conocidas.has(id)).flatMap(([, p]) => p);
    if (sueltos.length) lista.push({ id: -1, name: "Otros", permisos: sueltos });
    return lista;
  }, [catalogo]);

  const roles = matriz.roles;

  return (
    <div className={cn("max-h-[calc(100dvh-16rem)] min-h-[20rem] overflow-auto rounded-xl border bg-card", className)}>
      <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">Matriz de permisos por rol</caption>
        <thead className="sticky top-0 z-20 bg-card">
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-30 min-w-[18rem] border-b border-r bg-card px-4 py-3 text-left text-xs font-medium text-muted-foreground"
            >
              Permiso
            </th>
            {roles.map((r) => (
              <th key={r.id} scope="col" className="w-12 min-w-12 border-b px-1 pb-2 pt-3 align-bottom">
                <button
                  type="button"
                  onClick={() => onSeleccionarRol?.(r.id)}
                  title={r.name}
                  className="mx-auto flex h-28 w-10 items-end justify-center rounded hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="max-h-28 truncate text-xs font-medium [writing-mode:vertical-rl] rotate-180">{r.name}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grupos.map((cat) => (
            <Fragment key={cat.id}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={roles.length + 1}
                  className="sticky left-0 border-b bg-muted/70 px-4 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  {cat.name}
                </th>
              </tr>
              {cat.permisos.map((p) => (
                <tr key={p.id} className="group">
                  <th scope="row" className="sticky left-0 z-10 border-b border-r bg-card px-4 py-1.5 text-left font-normal group-hover:bg-accent/40">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm">{p.name}</span>
                      {p.sensitive && <StatusBadge tone="bad">sensible</StatusBadge>}
                    </div>
                    <div className="truncate font-mono text-xs text-muted-foreground">{p.slug}</div>
                  </th>
                  {roles.map((r) => {
                    const tiene = celdas.get(r.id)?.has(p.id) ?? false;
                    return (
                      <td
                        key={r.id}
                        className="border-b text-center group-hover:bg-accent/40"
                        aria-label={`${r.name}: ${tiene ? "sí" : "no"}`}
                      >
                        {tiene && (
                          <span
                            aria-hidden="true"
                            className={cn("mx-auto block h-2.5 w-2.5 rounded-full", p.sensitive ? "bg-red-600 dark:bg-red-400" : "bg-primary")}
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
