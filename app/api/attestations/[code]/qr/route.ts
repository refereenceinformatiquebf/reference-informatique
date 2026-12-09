import { NextResponse } from "next/server";
import { normalizeAttestationCode } from "@/lib/attestations/code";
import { attestationVerificationUrl } from "@/lib/attestations/pdf";
import { createQrPng, createQrSvg } from "@/lib/qr";

export const dynamic = "force-dynamic";

/**
 * QR code du lien de vérification : SVG par défaut, PNG avec ?format=png
 * (&download=1 pour forcer l'enregistrement). Aucun accès à la base : il ne
 * dépend que du code, qui ne change jamais.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const code = normalizeAttestationCode((await params).code);
  if (!code) {
    return NextResponse.json({ error: "Code invalide." }, { status: 400 });
  }

  const url = new URL(request.url);
  const png = url.searchParams.get("format") === "png";
  const target = attestationVerificationUrl(code);
  const headers: Record<string, string> = {
    "Cache-Control": "public, max-age=86400, immutable",
  };
  if (url.searchParams.get("download") === "1") {
    headers["Content-Disposition"] =
      `attachment; filename="QR-${code}.${png ? "png" : "svg"}"`;
  }

  if (png) {
    const buffer = await createQrPng(target);
    return new Response(new Uint8Array(buffer), {
      headers: { ...headers, "Content-Type": "image/png" },
    });
  }
  return new Response(await createQrSvg(target), {
    headers: { ...headers, "Content-Type": "image/svg+xml" },
  });
}
