import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma/client";
import { getCurrentProfile, getVerifiedAdmin } from "@/lib/auth/dal";
import { parseMonth, rowForMonth } from "@/lib/assistant/commission";
import { loadCommission } from "@/lib/assistant/commission-server";
import { generateCommissionPdf } from "@/lib/assistant/commission-pdf";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Relevé de commission d'un mois (PDF). Un assistant ne reçoit QUE le sien (le paramètre `assistant`
 * est ignoré pour lui) ; l'administrateur vérifié peut demander celui de n'importe quel assistant.
 * Toute autre personne reçoit « introuvable » : on ne confirme jamais l'existence d'un assistant.
 */
export async function GET(request: Request) {
  const notFound = () =>
    NextResponse.json({ error: "Relevé introuvable." }, { status: 404 });
  const profile = await getCurrentProfile();
  if (!profile)
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const url = new URL(request.url);
  let targetId: string | null = null;
  if (profile.role === "ASSISTANT") {
    targetId = profile.id;
  } else if (profile.role === "ADMIN") {
    // Même exigence que le reste de l'administration : double authentification validée.
    if (await getVerifiedAdmin()) {
      const wanted = url.searchParams.get("assistant") ?? "";
      targetId = UUID.test(wanted) ? wanted : null;
    }
  }
  if (!targetId) return notFound();

  const assistant = await prisma.profile.findUnique({
    where: { id: targetId },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!assistant || assistant.role !== "ASSISTANT") return notFound();

  const now = new Date();
  const month = parseMonth(url.searchParams.get("mois") ?? undefined, now);
  const data = await loadCommission(assistant.id, now);
  const pdf = await generateCommissionPdf({
    assistant: { name: assistant.name, email: assistant.email },
    month,
    row: rowForMonth(data.statement, month),
    lines: data.lines,
    payouts: data.payouts,
    currentRateBp: data.currentRateBp,
    issuedAt: now,
  });

  const slug =
    assistant.name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "assistant";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Releve-commission-${slug}-${month}.pdf"`,
      // Document financier personnel : jamais mis en cache partagé.
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
