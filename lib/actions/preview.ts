"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PREVIEW_COOKIE, isPreviewTarget } from "@/lib/auth/assistant-view";

/**
 * Ferme l'aperçu « voir comme » et ramène le propriétaire à la fiche de l'assistant. Ne demande
 * aucun droit : supprimer un cookie de préférence ne donne accès à rien. Vit hors de
 * lib/actions/admin/ car le cadre de l'assistant (qui n'importe jamais l'administration) l'utilise.
 */
export async function stopPreviewAction(): Promise<void> {
  const jar = await cookies();
  const id = jar.get(PREVIEW_COOKIE)?.value;
  jar.delete(PREVIEW_COOKIE);
  redirect(isPreviewTarget(id) ? `/admin/equipe/${id}` : "/admin/equipe");
}
