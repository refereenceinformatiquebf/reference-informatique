import type { Metadata } from "next";
import { AdminHeader, EmptyState } from "@/components/admin/ui";
import { StockAdminView } from "@/components/admin/stock-admin-view";
import { IconCle } from "@/components/icons";
import { requireAdmin } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma/client";
import {
  importStockAction,
  restockItemAction,
  withdrawItemAction,
} from "@/lib/actions/admin/stock";
import { isStockKind, type StockStatus } from "@/lib/stock/rules";
import {
  getStockCounts,
  listItems,
  type ItemFilters,
  type StockActor,
} from "@/lib/stock/server";

export const metadata: Metadata = { title: "Licences et codes" };
export const dynamic = "force-dynamic";

const STATUSES: StockStatus[] = ["DISPONIBLE", "ENVOYE", "RETIRE"];
const UUID = /^[0-9a-f-]{36}$/i;

/** Le stock de licences et de codes de l'assistant, vu et géré par le propriétaire. */
export default async function AdminStockPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const one = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

  const kind = one(params.kind);
  const status = one(params.status);
  const assistant = one(params.assistant);
  const filters: ItemFilters = {
    kind: kind && isStockKind(kind) ? kind : undefined,
    status: STATUSES.find((s) => s === status),
    assistantId: assistant && UUID.test(assistant) ? assistant : undefined,
    q: one(params.q)?.slice(0, 80),
  };

  const actor: StockActor = {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: "ADMIN",
  };
  let loaded: Awaited<ReturnType<typeof load>> | null = null;
  try {
    loaded = await load(actor, filters);
  } catch (error) {
    console.error(
      "[stock] lecture impossible :",
      error instanceof Error ? error.message : error,
    );
  }

  if (!loaded) {
    return (
      <>
        <AdminHeader title="Licences et codes" />
        <div className="border-line bg-paper rounded-2xl border">
          <EmptyState
            icon={<IconCle />}
            title="Le stock n'est pas encore installé"
            description="La migration de la base (tables du stock) doit être appliquée. Voir PROMPTS-ASSISTANT-PRO.md, étape 10."
          />
        </div>
      </>
    );
  }
  return (
    <StockAdminView
      counts={loaded.counts}
      items={loaded.items}
      assistants={loaded.assistants}
      filters={filters}
      importAction={importStockAction}
      restockAction={restockItemAction}
      withdrawAction={withdrawItemAction}
      now={new Date()}
    />
  );
}

async function load(actor: StockActor, filters: ItemFilters) {
  const [counts, items, assistants] = await Promise.all([
    getStockCounts(),
    listItems(actor, filters),
    prisma.profile.findMany({
      where: { role: "ASSISTANT" },
      select: { id: true, name: true, email: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return {
    counts,
    items,
    assistants: assistants.map((a) => ({
      id: a.id,
      label: a.name || a.email || "Assistant",
    })),
  };
}
