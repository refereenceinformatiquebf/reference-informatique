import type { Metadata } from "next";
import { AdminHeader, Panel } from "@/components/admin/ui";
import { getAllProducts } from "@/lib/catalog/live";
import { requireAssistantView } from "@/lib/auth/dal";
import { AssistantOrderForm } from "./assistant-order-form";

export const metadata: Metadata = { title: "Nouvelle commande" };
export const dynamic = "force-dynamic";

export default async function NewAssistantOrderPage() {
  await requireAssistantView();
  const products = await getAllProducts();
  return (
    <>
      <AdminHeader
        back={{ href: "/assistant/commandes", label: "Mes commandes" }}
        title="Nouvelle commande"
        subtitle="Pour un client qui paie en direct. La commande reste « en attente de paiement » : dès qu'il vous a payé, cliquez sur « Le client a payé » dans « Mes commandes ». Le client ne reçoit aucun message à la création."
      />
      <Panel className="max-w-3xl">
        <AssistantOrderForm
          products={products.map((product) => ({
            slug: product.slug,
            name: product.name,
            price: product.price,
            physical: product.delivery === "cle-physique",
          }))}
        />
      </Panel>
    </>
  );
}
