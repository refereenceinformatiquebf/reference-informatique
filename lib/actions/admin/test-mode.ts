"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/dal";
import { audit } from "@/lib/admin/audit";
import {
  TEST_COUNTRY_COOKIE,
  TEST_COUNTRY_MAX_AGE_SECONDS,
  TEST_COUNTRY_ON,
} from "@/lib/auth/test-country";

/**
 * Active le mode test : le propriétaire est vu comme un visiteur du Burkina Faso (formulaire de la clé,
 * produits réservés, paiement), depuis n'importe quel pays. Réservé à l'administrateur (double
 * authentification comprise) ; l'activation est journalisée ; le cookie ne donne aucun droit seul et
 * expire au bout de douze heures (voir lib/auth/test-country.ts).
 */
export async function startTestModeAction(): Promise<void> {
  const admin = await requireAdmin();
  const jar = await cookies();
  jar.set(TEST_COUNTRY_COOKIE, TEST_COUNTRY_ON, {
    // Lisible par le navigateur : il sert au bandeau « Mode test ». Aucun droit n'en découle.
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TEST_COUNTRY_MAX_AGE_SECONDS,
  });
  await audit(
    admin,
    "test-mode.start",
    "site",
    null,
    "Mode test activé : le site le voit comme un visiteur du Burkina Faso",
  );
  redirect("/admin/mode-test");
}
