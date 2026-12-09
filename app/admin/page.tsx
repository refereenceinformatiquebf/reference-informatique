import type { Metadata } from "next";
import { DashboardView } from "@/components/admin/dashboard-view";
import { getDashboardView } from "@/lib/admin/dashboard";

export const metadata: Metadata = { title: "Tableau de bord" };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  return <DashboardView data={await getDashboardView()} />;
}
