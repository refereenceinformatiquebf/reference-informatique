import { NextResponse } from "next/server";
import { normalizeAttestationCode } from "@/lib/attestations/code";
import { generateAttestationPdf } from "@/lib/attestations/pdf";
import { getPublicAttestation } from "@/lib/attestations/server";

export const dynamic = "force-dynamic";

/**
 * Public : quiconque connaît le lien (ou a scanné le QR code) peut télécharger le
 * PDF, comme sur la page de vérification. Le code n'est pas devinable (voir
 * lib/attestations/code.ts) et le PDF ne contient ni e-mail ni téléphone.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const code = normalizeAttestationCode((await params).code);
  const attestation = code ? await getPublicAttestation(code) : null;
  if (!attestation) {
    return NextResponse.json(
      { error: "Attestation introuvable." },
      { status: 404 },
    );
  }
  if (attestation.status === "REVOQUE") {
    return NextResponse.json(
      { error: "Cette attestation n'est plus valide." },
      { status: 410 },
    );
  }

  const pdf = await generateAttestationPdf(attestation);
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="Attestation-${attestation.code}.pdf"`,
      // Courte durée de cache : une révocation doit se voir rapidement.
      "Cache-Control": "public, max-age=0, s-maxage=60",
      "X-Robots-Tag": "noindex",
    },
  });
}
