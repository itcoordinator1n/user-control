"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useDashboardPermissions } from "../_hooks/use-dashboard-permissions";
import { DashboardSkeleton } from "../_components/shared/dashboard-skeleton";
import { DashboardNoAccess } from "../attendance-dashboard";

const VacationView = dynamic(
  () => import("../_components/vacations/vacation-view").then((m) => m.VacationView),
  { loading: () => <DashboardSkeleton />, ssr: false }
);

/** /page/dashboard/vacations — vacaciones por área, con URL propia. */
export default function VacationsRoutePage() {
  const router = useRouter();
  const { status } = useSession();
  const { canView, isAreaRestricted, userArea } = useDashboardPermissions();

  if (status === "loading") return <DashboardSkeleton />;
  if (!canView("vacations")) return <DashboardNoAccess />;

  return (
    <VacationView
      onBack={() => router.push("/page/dashboard")}
      allowedArea={isAreaRestricted ? userArea : null}
    />
  );
}
