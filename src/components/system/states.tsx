"use client";

/**
 * Estados de pantalla para el módulo Sistema (vacío, error, esqueleto, refrescar).
 * `PageHeader` y `Loading` se reexportan de `@/components/estados` para no duplicar.
 */

import type { ReactNode } from "react";
import { AlertTriangle, Inbox, RefreshCw, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export { PageHeader, Loading } from "@/components/estados";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center",
        className,
      )}
    >
      <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-base font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ message = "No se pudo cargar la información.", onRetry, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center",
        className,
      )}
    >
      <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden="true" />
      <p className="text-sm text-destructive">{message}</p>
      {onRetry && (
        <Button variant="outline" size="touch" className="mt-2" onClick={onRetry}>
          <RefreshCw aria-hidden="true" /> Reintentar
        </Button>
      )}
    </div>
  );
}

export interface ListSkeletonProps {
  rows?: number;
  className?: string;
}

/** Filas de 56px que imitan a GroupedListItem / fila de tabla. */
export function ListSkeleton({ rows = 8, className }: ListSkeletonProps) {
  return (
    <div className={cn("divide-y overflow-hidden rounded-xl border", className)} aria-busy="true" aria-label="Cargando">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex h-14 items-center gap-3 px-4">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export interface RefreshButtonProps {
  onClick: () => void;
  loading?: boolean;
  label?: string;
  className?: string;
}

export function RefreshButton({ onClick, loading = false, label = "Actualizar", className }: RefreshButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-touch"
      onClick={onClick}
      disabled={loading}
      aria-label={label}
      title={label}
      className={className}
    >
      <RefreshCw className={cn(loading && "animate-spin")} aria-hidden="true" />
    </Button>
  );
}
