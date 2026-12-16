"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ShieldOff } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { SystemPageShell, EmptyState, ListSkeleton } from "@/components/system";
import { cn } from "@/lib/utils";
import { seccionesPermitidas } from "./_lib/secciones";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const pathname = usePathname() ?? "";
  const router = useRouter();

  const secciones = seccionesPermitidas(session?.user);
  // Sección activa por prefijo de URL (/page/admin/usuarios/123 → usuarios)
  const activa = secciones.find((s) => pathname === s.href || pathname.startsWith(s.href + "/"))?.id ?? "";

  return (
    <SystemPageShell title="Sistema" subtitle="Usuarios, roles y auditoría del portal">
      {status === "loading" ? (
        <ListSkeleton rows={6} />
      ) : secciones.length === 0 ? (
        <EmptyState
          icon={ShieldOff}
          title="Tu rol no tiene secciones habilitadas"
          description="Pide a TI que te asigne permisos de usuarios, roles o auditoría."
          action={
            <Button asChild variant="outline" size="touch">
              <Link href="/page/profile">Ir a mi perfil</Link>
            </Button>
          }
        />
      ) : (
        <>
          {/* Móvil/tablet: control segmentado */}
          <Tabs value={activa} onValueChange={(v) => {
            const destino = secciones.find((s) => s.id === v);
            if (destino) router.push(destino.href);
          }} className="lg:hidden">
            <TabsList
              className="grid h-10 w-full"
              style={{ gridTemplateColumns: `repeat(${secciones.length}, minmax(0, 1fr))` }}
            >
              {secciones.map((s) => (
                <TabsTrigger key={s.id} value={s.id} className="h-8">
                  {s.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {/* Escritorio: pestañas subrayadas */}
          <nav aria-label="Secciones de Sistema" className="hidden border-b lg:flex">
            {secciones.map((s) => {
              const esActiva = s.id === activa;
              return (
                <Link
                  key={s.id}
                  href={s.href}
                  aria-current={esActiva ? "page" : undefined}
                  className={cn(
                    "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    esActiva
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                  )}
                >
                  {s.label}
                </Link>
              );
            })}
          </nav>

          <div>{children}</div>
        </>
      )}
    </SystemPageShell>
  );
}
