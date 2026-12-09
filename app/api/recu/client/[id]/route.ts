import { NextResponse } from "next/server";
import { getCurrentProfile, getVerifiedAdmin } from "@/lib/auth/dal";
import { generateReceiptPdf } from "@/lib/receipts/pdf";
import { isClientId } from "@/lib/whatsapp-clients/rules";
import { issueReceipt, type StaffActor } from "@/lib/whatsapp-clients/server";

export const dynamic = "force-dynamic";

/**
 * Reçu d'un client WhatsApp (PDF). Réservé à l'administrateur vérifié et à l'assistant qui a
 * enregistré la fiche. Toute autre personne reçoit la même réponse « introuvable » : on ne confirme
 * jamais qu'une fiche existe. La première demande attribue le numéro du reçu (décision D9).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const notFound = () =>
    NextResponse.json({ error: "Reçu introuvable." }, { status: 404 });

  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  let actor: StaffActor | null = null;
  if (profile.role === "ADMIN") {
    // Même exigence que le reste de l'administration : double authentification validée.
    const admin = await getVerifiedAdmin();
    if (admin)
      actor = {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: "ADMIN",
      };
  } else if (profile.role === "ASSISTANT") {
    actor = {
      id: profile.id,
      email: profile.email,
      name: profile.name,
      role: "ASSISTANT",
    };
  }
  if (!actor || !isClientId(id)) return notFound();

  const result = await issueReceipt(actor, id);
  if (!result.ok) {
    if (result.code === "not_found") return notFound();
    return NextResponse.json({ error: result.message }, { status: 409 });
  }

  const pdf = await generateReceiptPdf(result.data);
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="Recu-${result.data.number}.pdf"`,
      // Document personnel : jamais mis en cache partagé.
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
