"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma/client";
import { requireAdmin } from "@/lib/auth/dal";
import { audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { ensureAccount } from "@/lib/checkout/buyer";
import { normalizeEmail } from "@/lib/auth/email-links";

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Donne le rôle d'assistant à une personne. Si elle n'a pas encore de compte, il est créé
 * sans mot de passe : elle se connecte ensuite avec son adresse (lien reçu par e-mail).
 * Un administrateur ne devient jamais assistant par ce chemin (ce serait une rétrogradation
 * silencieuse).
 */
export async function addAssistantAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 100);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return fail("Adresse email invalide.");

  const existing = await prisma.profile.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });
  if (existing?.role === "ADMIN") {
    return fail(
      "Cette adresse est celle d'un administrateur : elle garde son rôle. Utilisez une autre adresse pour l'assistant.",
    );
  }
  if (existing?.role === "ASSISTANT") {
    return done(`${existing.name} est déjà assistant.`);
  }

  let profile = existing;
  if (!profile) {
    try {
      profile = (await ensureAccount({ email, name: name || undefined }))
        .profile;
    } catch (error) {
      console.error("[team] création du compte impossible :", error);
      return fail("Le compte n'a pas pu être créé. Réessayez dans un instant.");
    }
  }

  const placeholder = profile.email
    ? profile.name === profile.email.split("@")[0]
    : false;
  await prisma.profile.update({
    where: { id: profile.id },
    data: {
      role: "ASSISTANT",
      ...(name && placeholder ? { name } : {}),
    },
  });
  await audit(
    admin,
    "assistant.add",
    "assistant",
    profile.id,
    `${email} devient assistant`,
  );
  revalidatePath("/admin/equipe");
  revalidatePath("/admin");
  return done(
    `${name || profile.name} est maintenant assistant. Elle ou il se connecte avec « Recevoir un lien de connexion » sur la page de connexion, avec cette adresse.`,
  );
}

/** Retire le rôle d'assistant : le compte reste un compte client, les commandes créées restent. */
export async function removeAssistantAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get("profileId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!UUID.test(id)) return fail("Assistant introuvable.");
  if (reason.length < 5)
    return fail("Indiquez un motif (5 caractères minimum).");

  const target = await prisma.profile.findUnique({ where: { id } });
  if (!target || target.role !== "ASSISTANT")
    return fail("Cette personne n'est pas assistant.");

  await prisma.profile.update({ where: { id }, data: { role: "CLIENT" } });
  await audit(
    admin,
    "assistant.remove",
    "assistant",
    id,
    `${target.email ?? target.name} n'est plus assistant : ${reason}`,
  );
  revalidatePath("/admin/equipe");
  revalidatePath("/admin");
  return done("Assistant retiré. Les commandes qu'il a créées restent.");
}
