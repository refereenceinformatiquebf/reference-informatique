"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma/client";
import { requireAdmin } from "@/lib/auth/dal";
import { actorLabel, audit, diff } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import {
  attestationInputSchema,
  parseTopics,
  type AttestationInput,
} from "@/lib/attestations/model";
import {
  attestationVerificationUrl,
  generateAttestationPdf,
} from "@/lib/attestations/pdf";
import {
  createAttestation,
  getAttestationById,
  markAttestationSent,
  setAttestationStatus,
  toAttestationView,
  updateAttestation,
} from "@/lib/attestations/server";
import { sendAttestationEmail } from "@/lib/email/send";

export type AttestationFormState =
  | {
      ok: boolean;
      message: string;
      attestationId?: string;
      errors?: Record<string, string[]>;
    }
  | undefined;

function refresh(id?: string) {
  revalidatePath("/admin/attestations");
  if (id) revalidatePath(`/admin/attestations/${id}`);
  revalidatePath("/espace-client");
}

/** Le client dont l'e-mail correspond, s'il a un compte : l'attestation apparaît dans son espace. */
async function profileIdForEmail(email: string | null) {
  if (!email) return null;
  const profile = await prisma.profile.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  return profile?.id ?? null;
}

async function productIdForSlug(slug: string) {
  if (!slug) return null;
  const product = await prisma.product.findUnique({
    where: { slug },
    select: { id: true },
  });
  return product?.id ?? null;
}

const text = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "");

/** Génère le PDF puis l'envoie à l'adresse de l'attestation. Ne lève jamais : renvoie le résultat. */
async function deliverByEmail(row: {
  id: string;
  email: string | null;
  fullName: string;
  formation: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!row.email) return { ok: false, error: "Aucune adresse e-mail." };
  const full = await getAttestationById(row.id);
  if (!full || full.status !== "VALIDE") {
    return { ok: false, error: "Attestation introuvable ou révoquée." };
  }
  try {
    const view = toAttestationView(full);
    await sendAttestationEmail({
      to: row.email,
      clientName: row.fullName,
      formation: row.formation,
      code: view.code,
      verifyUrl: attestationVerificationUrl(view.code),
      pdf: await generateAttestationPdf(view),
    });
    await markAttestationSent(row.id);
    return { ok: true };
  } catch (error) {
    console.error("[attestations] envoi impossible :", error);
    return { ok: false, error: "L'envoi de l'e-mail a échoué." };
  }
}

/** Lit et vérifie le formulaire d'une attestation (création et correction). */
function parseForm(formData: FormData) {
  return attestationInputSchema.safeParse({
    fullName: text(formData, "fullName"),
    email: text(formData, "email"),
    formation: text(formData, "formation"),
    duration: text(formData, "duration"),
    topics: parseTopics(text(formData, "topics")),
    startDate: text(formData, "startDate"),
    endDate: text(formData, "endDate"),
    issuedOn: text(formData, "issuedOn"),
  });
}

/** Délivre une attestation à une personne (client du site ou non). */
export async function createAttestationAction(
  _state: AttestationFormState,
  formData: FormData,
): Promise<AttestationFormState> {
  const admin = await requireAdmin();
  const parsed = parseForm(formData);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Vérifiez le formulaire.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }
  const input: AttestationInput = {
    ...parsed.data,
    profileId: await profileIdForEmail(parsed.data.email),
    productId: await productIdForSlug(text(formData, "productSlug")),
  };

  const { id, code } = await createAttestation(input, actorLabel(admin));
  await audit(
    admin,
    "attestation.create",
    "attestation",
    id,
    `Attestation ${code} délivrée à ${input.fullName} (${input.formation})`,
  );

  let message = `Attestation ${code} délivrée.`;
  if (formData.get("send") === "on") {
    if (!input.email) {
      message += " Aucun e-mail n'a été envoyé : pas d'adresse.";
    } else {
      const sent = await deliverByEmail({
        id,
        email: input.email,
        fullName: input.fullName,
        formation: input.formation,
      });
      message += sent.ok
        ? ` Envoyée à ${input.email}.`
        : ` ${sent.error} Vous pouvez réessayer depuis sa fiche.`;
    }
  }
  refresh(id);
  return { ok: true, message, attestationId: id };
}

/** Corrige une attestation valide ; peut renvoyer la version corrigée par e-mail. */
export async function updateAttestationAction(
  _state: AttestationFormState,
  formData: FormData,
): Promise<AttestationFormState> {
  const admin = await requireAdmin();
  const row = await getAttestationById(text(formData, "attestationId"));
  if (!row) return { ok: false, message: "Attestation introuvable." };
  if (row.status !== "VALIDE") {
    return {
      ok: false,
      message: "Rétablissez d'abord cette attestation pour la corriger.",
    };
  }
  const parsed = parseForm(formData);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Vérifiez le formulaire.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }
  const input: AttestationInput = {
    ...parsed.data,
    // Même adresse : l'attestation reste dans le même compte client.
    profileId:
      parsed.data.email === (row.email?.toLowerCase() ?? null)
        ? row.profileId
        : await profileIdForEmail(parsed.data.email),
    productId:
      (await productIdForSlug(text(formData, "productSlug"))) ?? row.productId,
  };

  const before = toAttestationView(row);
  const changes = diff(
    {
      ...before,
      email: row.email,
      profileId: row.profileId,
      productId: row.productId,
    },
    input,
  );
  const changed = Object.keys(changes).length > 0;
  if (changed) {
    await updateAttestation(row.id, input);
    await audit(
      admin,
      "attestation.update",
      "attestation",
      row.id,
      `Attestation ${row.code} corrigée (${input.fullName})`,
      changes,
    );
  }

  let message = changed
    ? "Corrections enregistrées. Le code et le QR code ne changent pas."
    : "Aucune modification.";
  if (formData.get("send") === "on") {
    if (!input.email) {
      message += " Aucun e-mail n'a été envoyé : pas d'adresse.";
    } else {
      const sent = await deliverByEmail({
        id: row.id,
        email: input.email,
        fullName: input.fullName,
        formation: input.formation,
      });
      message += sent.ok
        ? ` Envoyée à ${input.email}.`
        : ` ${sent.error} Vous pouvez réessayer depuis sa fiche.`;
    }
  }
  refresh(row.id);
  revalidatePath(`/verification/${row.code}`);
  return { ok: true, message, attestationId: row.id };
}

/**
 * Délivre une attestation à chaque acheteur sélectionné d'une formation. Un acheteur
 * qui en a déjà une (valide) pour cette formation est ignoré : jamais de doublon.
 */
export async function createAttestationBatchAction(
  _state: AttestationFormState,
  formData: FormData,
): Promise<AttestationFormState> {
  const admin = await requireAdmin();
  const productId = text(formData, "productId");
  const profileIds = formData
    .getAll("profileId")
    .map(String)
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!/^[0-9a-f-]{36}$/i.test(productId))
    return { ok: false, message: "Formation inconnue." };
  if (profileIds.length === 0)
    return { ok: false, message: "Cochez au moins une personne." };
  if (profileIds.length > 200)
    return { ok: false, message: "200 personnes au maximum à la fois." };

  const common = {
    formation: text(formData, "formation"),
    duration: text(formData, "duration"),
    topics: parseTopics(text(formData, "topics")),
    startDate: text(formData, "startDate"),
    endDate: text(formData, "endDate"),
    issuedOn: text(formData, "issuedOn"),
  };
  const check = attestationInputSchema.safeParse({
    ...common,
    fullName: "Participant",
  });
  if (!check.success) {
    return {
      ok: false,
      message: "Vérifiez le formulaire.",
      errors: check.error.flatten().fieldErrors,
    };
  }

  const [profiles, existing] = await Promise.all([
    prisma.profile.findMany({
      where: { id: { in: profileIds } },
      select: { id: true, name: true, email: true },
    }),
    prisma.attestation.findMany({
      where: {
        productId,
        status: "VALIDE",
        profileId: { in: profileIds },
      },
      select: { profileId: true },
    }),
  ]);
  const already = new Set(existing.map((row) => row.profileId));
  const sendEmails = formData.get("send") === "on";

  let created = 0;
  let skipped = 0;
  let emailed = 0;
  let failedEmails = 0;
  for (const profile of profiles) {
    if (already.has(profile.id)) {
      skipped += 1;
      continue;
    }
    const input: AttestationInput = {
      ...check.data,
      fullName: profile.name,
      email: profile.email?.toLowerCase() ?? null,
      profileId: profile.id,
      productId,
    };
    const { id } = await createAttestation(input, actorLabel(admin));
    created += 1;
    if (sendEmails && input.email) {
      const sent = await deliverByEmail({
        id,
        email: input.email,
        fullName: input.fullName,
        formation: input.formation,
      });
      if (sent.ok) emailed += 1;
      else failedEmails += 1;
    }
  }

  await audit(
    admin,
    "attestation.batch",
    "product",
    productId,
    `${created} attestation(s) délivrée(s) en lot pour « ${check.data.formation} »${skipped ? `, ${skipped} déjà délivrée(s)` : ""}`,
  );
  refresh();
  const parts = [
    `${created} attestation${created > 1 ? "s" : ""} délivrée${created > 1 ? "s" : ""}`,
  ];
  if (skipped)
    parts.push(
      `${skipped} déjà délivrée${skipped > 1 ? "s" : ""} (ignorée${skipped > 1 ? "s" : ""})`,
    );
  if (sendEmails)
    parts.push(
      `${emailed} e-mail${emailed > 1 ? "s" : ""} envoyé${emailed > 1 ? "s" : ""}`,
    );
  if (failedEmails)
    parts.push(
      `${failedEmails} envoi${failedEmails > 1 ? "s" : ""} en échec (à refaire depuis la fiche)`,
    );
  return { ok: true, message: `${parts.join(" · ")}.` };
}

/** Révoque (page « non valide », PDF refusé) ou rétablit une attestation. */
export async function setAttestationStatusAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = text(formData, "attestationId");
  const target = text(formData, "status") === "REVOQUE" ? "REVOQUE" : "VALIDE";
  const reason = text(formData, "reason").trim();
  const row = await getAttestationById(id);
  if (!row) return fail("Attestation introuvable.");
  if (target === "REVOQUE" && reason.length < 5)
    return fail("Indiquez un motif (5 caractères minimum).");
  if (row.status === target)
    return done(
      target === "REVOQUE"
        ? "Cette attestation est déjà révoquée."
        : "Cette attestation est déjà valide.",
    );

  await setAttestationStatus(id, target, target === "REVOQUE" ? reason : null);
  await audit(
    admin,
    target === "REVOQUE" ? "attestation.revoke" : "attestation.restore",
    "attestation",
    id,
    target === "REVOQUE"
      ? `Attestation ${row.code} révoquée : ${reason}`
      : `Attestation ${row.code} rétablie`,
  );
  refresh(id);
  return done(
    target === "REVOQUE"
      ? "Attestation révoquée : la page publique l'indique et le PDF n'est plus servi."
      : "Attestation rétablie.",
  );
}

/** Envoie (ou renvoie) l'attestation par e-mail, PDF en pièce jointe. */
export async function sendAttestationEmailAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = text(formData, "attestationId");
  const row = await getAttestationById(id);
  if (!row) return fail("Attestation introuvable.");
  if (row.status !== "VALIDE")
    return fail("Une attestation révoquée ne s'envoie pas.");
  if (!row.email) return fail("Cette attestation n'a pas d'adresse e-mail.");

  const sent = await deliverByEmail({
    id,
    email: row.email,
    fullName: row.fullName,
    formation: row.formation,
  });
  if (!sent.ok) return fail(`${sent.error} Réessayez dans un instant.`);
  await audit(
    admin,
    "attestation.send",
    "attestation",
    id,
    `Attestation ${row.code} envoyée à ${row.email}`,
  );
  refresh(id);
  return done(`Attestation envoyée à ${row.email}.`);
}
