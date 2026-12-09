import { NextResponse } from "next/server";
import { findOrderByToken } from "@/lib/checkout/access";
import { accessLinkExpired } from "@/lib/checkout/rules";
import { receiptResponse } from "@/lib/receipts/response";
import { loadReceipt } from "@/lib/receipts/server";

export const dynamic = "force-dynamic";

/**
 * Reçu de paiement par le lien personnel de la commande (celui de l'e-mail) : qui le
 * présente prouve qu'il lit la boîte de l'acheteur, comme pour la page de suivi.
 * Même durée de validité que ce lien.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const order = await findOrderByToken(token);
  if (!order) {
    return NextResponse.json({ error: "Reçu introuvable." }, { status: 404 });
  }
  if (order.status === "PAYE" && accessLinkExpired(order)) {
    return NextResponse.json(
      {
        error:
          "Ce lien n'est plus valable. Connectez-vous à votre espace client pour retrouver votre reçu.",
      },
      { status: 410 },
    );
  }
  return receiptResponse(await loadReceipt(order.id), request);
}
