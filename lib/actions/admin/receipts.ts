"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma/client";
import { requireAdmin } from "@/lib/auth/dal";
import { actorLabel, audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { addOrderEvent, getClientEmail } from "@/lib/orders";
import { sendReceiptEmail } from "@/lib/email/send";
import { generateReceiptPdf } from "@/lib/receipts/pdf";
import { loadReceipt } from "@/lib/receipts/server";

/** Envoie au client le reçu de paiement de sa commande (PDF en pièce jointe). */
export async function sendReceiptEmailAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "");
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { profile: true },
  });
  if (!order) return fail("Commande introuvable.");

  const email = await getClientEmail(order.profile);
  if (!email) return fail("Ce client n'a pas d'adresse e-mail connue.");

  const receipt = await loadReceipt(order.id);
  if (!receipt.ok) {
    return fail(
      receipt.reason === "refunded"
        ? "Cette commande a été remboursée : pas de reçu."
        : receipt.reason === "not_paid"
          ? "Seule une commande payée a un reçu."
          : "Commande introuvable.",
    );
  }

  try {
    await sendReceiptEmail({
      to: email,
      clientName: order.profile.name,
      productName: receipt.productName,
      amount: receipt.data.total,
      receiptNumber: receipt.data.number,
      orderId: order.id,
      pdf: await generateReceiptPdf(receipt.data),
    });
  } catch (error) {
    console.error("[receipts] envoi impossible :", error);
    return fail(
      "L'envoi a échoué. Consultez « E-mails envoyés » pour le détail.",
    );
  }

  await addOrderEvent(
    order.id,
    "EMAIL",
    `Reçu de paiement ${receipt.data.number} envoyé au client.`,
    actorLabel(admin),
  );
  await audit(
    admin,
    "order.send_receipt",
    "order",
    order.id,
    `Reçu ${receipt.data.number} envoyé à ${email}`,
  );
  revalidatePath(`/admin/commandes/${order.id}`);
  return done(`Reçu ${receipt.data.number} envoyé à ${email}.`);
}
