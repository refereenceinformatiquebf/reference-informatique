import "server-only";
import { NextResponse } from "next/server";
import { generateReceiptPdf } from "./pdf";
import type { ReceiptResult } from "./server";

/** Réponse HTTP d'un reçu : le PDF, ou le refus expliqué (commande non payée, remboursée, introuvable). */
export async function receiptResponse(
  result: ReceiptResult,
  request: Request,
): Promise<Response> {
  if (!result.ok) {
    if (result.reason === "not_paid") {
      return NextResponse.json(
        { error: "Aucun reçu : cette commande n'est pas payée." },
        { status: 409 },
      );
    }
    if (result.reason === "refunded") {
      return NextResponse.json(
        { error: "Aucun reçu : cette commande a été remboursée." },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: "Reçu introuvable." }, { status: 404 });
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
