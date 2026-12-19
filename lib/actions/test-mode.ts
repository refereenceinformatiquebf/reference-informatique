"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { TEST_COUNTRY_COOKIE } from "@/lib/auth/test-country";

/**
 * Désactive le mode test. Ne demande aucun droit : supprimer un cookie de préférence ne donne accès
 * à rien (et le bandeau qui l'appelle vit sur le site public). Vit hors de lib/actions/admin/ pour la
 * même raison que stopPreviewAction.
 */
export async function stopTestModeAction(): Promise<void> {
  const jar = await cookies();
  jar.delete(TEST_COUNTRY_COOKIE);
  redirect("/admin/mode-test");
}
