"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useDashboardPermissions } from "../_hooks/use-dashboard-permissions";
import { DashboardSkeleton } from "../_components/shared/dashboard-skeleton";
import { DashboardNoAccess } from "../attendance-dashboard";

const PermissionsDashboard = dynamic(
  () => import("../_components/permissions/permissions-view"),
  { loading: () => <DashboardSkeleton />, ssr: false }
);

/** /page/dashboard/permissions — permisos por área, con URL propia. */
export default function PermissionsRoutePage() {
  const router = useRouter();
  const { status } = useSession();
  const { canView } = useDashboardPermissions();

  if (status === "loading") return <DashboardSkeleton />;
  if (!canView("permissions")) return <DashboardNoAccess />;

  return (
    <PermissionsDashboard
      showPermissionDetail={true}
      // La vista "cierra el detalle" poniendo false: eso aquí es volver al resumen.
      setShowPermissionDetail={(abierto) => { if (!abierto) router.push("/page/dashboard"); }}
    />
  );
}
