"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useDashboardPermissions } from "../_hooks/use-dashboard-permissions";
import { DashboardSkeleton } from "../_components/shared/dashboard-skeleton";
import { DashboardNoAccess } from "../attendance-dashboard";

const AttendanceView = dynamic(
  () => import("../_components/attendance/attendance-view").then((m) => m.AttendanceView),
  { loading: () => <DashboardSkeleton />, ssr: false }
);

/** /page/dashboard/attendance — detalle de asistencias, con URL propia. */
export default function AttendanceRoutePage() {
  const router = useRouter();
  const { status } = useSession();
  const { canView, isAreaRestricted, userArea } = useDashboardPermissions();

  // Con la sesión aún cargando `canView` es false para todo; sin esto parpadea "Sin acceso".
  if (status === "loading") return <DashboardSkeleton />;
  if (!canView("attendance")) return <DashboardNoAccess />;

  return (
    <AttendanceView
      onBack={() => router.push("/page/dashboard")}
      allowedArea={isAreaRestricted ? userArea : null}
      onNavigateToPermission={(id) => router.push(`/page/dashboard/permissions?id=${id}`)}
    />
  );
}
