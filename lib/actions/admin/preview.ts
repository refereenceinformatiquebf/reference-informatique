"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/dal";
import { audit } from "@/lib/admin/audit";
import { prisma } from "@/lib/prisma/client";
import {
  PREVIEW_COOKIE,
  PREVIEW_MAX_AGE_SECONDS,
  isPreviewTarget,
} from "@/lib/auth/assistant-view";

/**
 * Ouvre l'aperçu « voir comme » : le propriétaire regarde l'espace d'un assistant exactement comme
 * il le voit, en lecture seule. Réservé à l'administrateur (double authentification comprise) ;
 * la cible doit être un assistant ; l'ouverture est journalisée. Le cookie ne donne aucun droit
 * seul (voir lib/auth/assistant-view.ts) et expire au bout de deux heures.
 */
export async function startPreviewAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const raw = formData.get("assistantId");
  const id = typeof raw === "string" ? raw : undefined;
  if (!isPreviewTarget(id)) redirect("/admin/equipe");

  const target = await prisma.profile.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!target || target.role !== "ASSISTANT") redirect("/admin/equipe");

  const jar = await cookies();
  jar.set(PREVIEW_COOKIE, target.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PREVIEW_MAX_AGE_SECONDS,
  });
  await audit(
    admin,
    "assistant.preview",
    "assistant",
    target.id,
    `Aperçu de l'espace de ${target.name || target.email || "l'assistant"}`,
  );
  redirect("/assistant");
}
