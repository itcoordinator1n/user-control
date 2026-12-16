"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/system";
import { cn } from "@/lib/utils";
import type { OrdenLista, Usuario } from "../_lib/usuarios.api";
import { accesoRelativo, nombrePropio, telefonoBonito } from "../_lib/formato";
import { AvatarUsuario } from "./avatar-usuario";
import { estadoUsuario } from "./fila-usuario";

export interface TablaUsuariosProps {
  items: Usuario[];
  seleccionadoId: number | null;
  onSeleccionar: (id: number) => void;
  sort: OrdenLista;
  dir: "asc" | "desc";
  onSort: (sort: OrdenLista, dir: "asc" | "desc") => void;
}

interface Columna {
  key: string;
  label: string;
  sort?: OrdenLista;
  className?: string;
}

const COLUMNAS: Columna[] = [
  { key: "name", label: "Nombre", sort: "name", className: "min-w-[14rem]" },
  { key: "username", label: "Usuario" },
  { key: "phone", label: "Teléfono" },
  { key: "area", label: "Área", sort: "area" },
  { key: "roles", label: "Roles", className: "min-w-[12rem]" },
  { key: "status", label: "Estado" },
  { key: "lastAccess", label: "Último acceso", sort: "lastAccess", className: "text-right" },
];

/** Tabla densa de escritorio (xl). Encabezados ordenables en Nombre, Área y Último acceso. */
export function TablaUsuarios({ items, seleccionadoId, onSeleccionar, sort, dir, onSort }: TablaUsuariosProps) {
  const alternar = (col: OrdenLista) => {
    if (sort === col) onSort(col, dir === "asc" ? "desc" : "asc");
    else onSort(col, col === "lastAccess" ? "desc" : "asc");
  };

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {COLUMNAS.map((c) => {
              const activa = c.sort && sort === c.sort;
              return (
                <TableHead
                  key={c.key}
                  aria-sort={activa ? (dir === "asc" ? "ascending" : "descending") : c.sort ? "none" : undefined}
                  className={cn("h-10 whitespace-nowrap", c.className)}
                >
                  {c.sort ? (
                    <button
                      type="button"
                      onClick={() => alternar(c.sort!)}
                      className={cn(
                        "-mx-2 inline-flex h-8 items-center gap-1 rounded px-2 text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        activa && "text-foreground",
                      )}
                    >
                      {c.label}
                      {activa ? (
                        dir === "asc" ? <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    <span className="text-xs font-medium">{c.label}</span>
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((u) => {
            const estado = estadoUsuario(u);
            const sel = u.id === seleccionadoId;
            return (
              <TableRow
                key={u.id}
                tabIndex={0}
                aria-selected={sel}
                onClick={() => onSeleccionar(u.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSeleccionar(u.id); } }}
                className={cn("cursor-pointer focus-visible:outline-none focus-visible:bg-accent", sel && "bg-primary/10 hover:bg-primary/15")}
              >
                <TableCell className="py-2">
                  <div className="flex items-center gap-2.5">
                    <AvatarUsuario nombre={u.name} area={u.area?.name} size="sm" />
                    <div className="min-w-0">
                      <div className={cn("truncate text-sm font-medium", !u.active && "text-muted-foreground")}>{nombrePropio(u.name)}</div>
                      {u.position && <div className="truncate text-xs text-muted-foreground">{u.position}</div>}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="py-2 text-sm">{u.username}</TableCell>
                <TableCell className="py-2 text-sm tabular-nums">{u.phone ? telefonoBonito(u.phone) : <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="py-2 text-sm">{u.area?.name ?? <span className="text-muted-foreground">—</span>}</TableCell>
                <TableCell className="py-2">
                  <div className="flex flex-wrap gap-1">
                    {u.roles.slice(0, 3).map((r) => (
                      <Badge key={r.id} variant="outline" className="font-normal">{r.name}</Badge>
                    ))}
                    {u.roles.length > 3 && (
                      <Badge variant="secondary" className="font-normal tabular-nums" title={u.roles.slice(3).map((r) => r.name).join(", ")}>
                        +{u.roles.length - 3}
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="py-2"><StatusBadge tone={estado.tone}>{estado.label}</StatusBadge></TableCell>
                <TableCell className="py-2 text-right text-sm text-muted-foreground tabular-nums">{accesoRelativo(u.lastAccess)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
