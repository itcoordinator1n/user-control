"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "./responsive-dialog";

export interface ConfirmDestructiveProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
}

/** Confirmación de acción destructiva. Botones apilados en móvil, en fila en `sm+`. */
export function ConfirmDestructive({
  open, onOpenChange, title, description,
  confirmLabel = "Eliminar", cancelLabel = "Cancelar", onConfirm, loading = false,
}: ConfirmDestructiveProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(v) => { if (!loading) onOpenChange(v); }}
      title={title}
      description={description}
      size="sm"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="touch"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="touch"
            disabled={loading}
            onClick={() => void onConfirm()}
            aria-busy={loading}
          >
            {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </Button>
        </div>
      }
    />
  );
}
