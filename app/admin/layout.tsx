import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth/dal";
import { signOut } from "@/lib/actions/auth";
import { adminBadgeCounts } from "@/lib/admin/counts";
import {
  buildAdminAlerts,
  buildAdminNav,
  paymentModeOf,
} from "@/lib/admin/nav";
import { AdminShell } from "@/components/admin/admin-shell";

export const metadata: Metadata = {
  title: { default: "Administration", template: "%s — Administration" },
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await requireAdmin();
  const counts = await adminBadgeCounts();

  return (
    <AdminShell
      groups={buildAdminNav(counts)}
      alerts={buildAdminAlerts(counts)}
      mode={paymentModeOf(process.env.SASPAY_SECRET_KEY)}
      admin={{
        name: admin.name || admin.email || "Administrateur",
        email: admin.email ?? "",
      }}
      signOutAction={signOut}
    >
      {children}
    </AdminShell>
  );
}
