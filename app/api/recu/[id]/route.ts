import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma/client";
import { getCurrentProfile, getVerifiedAdmin } from "@/lib/auth/dal";
import { isOrderIdShape } from "@/lib/checkout/rules";
import { canViewReceipt } from "@/lib/receipts/model";
import { receiptResponse } from "@/lib/receipts/response";
import { loadReceipt } from "@/lib/receipts/server";

export const dynamic = "force-dynamic";

/**
 * Reçu de paiement d'une commande. Réservé au client propriétaire (connecté) et à
 * l'administrateur vérifié. Toute autre personne reçoit la même réponse « introuvable » :
 * on ne confirme jamais qu'une commande existe.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const notFound = () =>
    NextResponse.json({ error: "Reçu introuvable." }, { status: 404 });
  if (!isOrderIdShape(id)) return notFound();

  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const order = await prisma.order.findUnique({
    where: { id },
    select: { profileId: true },
  });
  if (!order) return notFound();

  const admin = profile.role === "ADMIN" ? await getVerifiedAdmin() : null;
  const allowed = canViewReceipt(
    { role: admin ? "ADMIN" : "CLIENT", profileId: profile.id },
    order,
  );
  if (!allowed) return notFound();

  return receiptResponse(await loadReceipt(id), request);
}
