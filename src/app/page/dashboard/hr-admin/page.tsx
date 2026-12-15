"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useDashboardPermissions } from "../_hooks/use-dashboard-permissions";
import { DashboardSkeleton } from "../_components/shared/dashboard-skeleton";
import { DashboardNoAccess } from "../attendance-dashboard";

const HRAdminView = dynamic(
  () => import("../_components/hr-admin/hr-admin-view").then((m) => m.HRAdminView),
  { loading: () => <DashboardSkeleton />, ssr: false }
);

/** /page/dashboard/hr-admin — configuración de RR.HH., con URL propia. */
export default function HRAdminRoutePage() {
  const router = useRouter();
  const { status } = useSession();
  const { canView } = useDashboardPermissions();

  if (status === "loading") return <DashboardSkeleton />;
  if (!canView("hr-admin")) return <DashboardNoAccess />;

  return <HRAdminView onBack={() => router.push("/page/dashboard")} />;
}
