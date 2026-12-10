/**
 * Logique commune des actions « Clients WhatsApp », partagée par l'espace de l'assistant et par
 * l'administration. Chaque fichier d'action vérifie le RÔLE (requireAssistant / requireAdmin) puis
 * appelle ces fonctions avec l'acteur : la règle de propriété (l'assistant ne touche que ses fiches)
 * est appliquée par la couche de données, jamais ici.
 */
import type { ActionResult } from "@/lib/admin/action";
import { done, fail } from "@/lib/admin/action";
import {
  EMAIL_REFUSAL_MESSAGES,
  clientSchema,
  isClientId,
  readClientForm,
} from "./rules";
import {
  deleteClient,
  noteContact,
  registerClient,
  sendConfirmationEmail,
  sendReceiptEmail,
  setArchived,
  updateClient,
  type ConfirmationSender,
  type ContactChannel,
  type ReceiptSender,
  type StaffActor,
} from "./server";
import type { ReceiptData } from "@/lib/receipts/model";

/** Résultat d'un formulaire de fiche (création ou modification). */
export type ClientFormState =
  | {
      ok: boolean;
      message: string;
      errors?: Record<string, string[]>;
      /** Fiches déjà enregistrées avec ce numéro (l'assistant peut confirmer quand même). */
      duplicates?: { name: string; service: string; servedOn: string }[];
      id?: string;
      /** Code d'un message à afficher sur la fiche après redirection (jamais de texte libre dans l'adresse). */
      flash?: Flash;
    }
  | undefined;

export type Flash =
  "created" | "created_email_sent" | "created_email_failed" | "updated";

export const FLASH_MESSAGES: Record<Flash, string> = {
  created: "Fiche enregistrée.",
  created_email_sent: "Fiche enregistrée. L'e-mail de confirmation est parti.",
  created_email_failed:
    "Fiche enregistrée. L'e-mail de confirmation n'est pas parti : vous pouvez le renvoyer ci-dessous.",
  updated: "Modifications enregistrées.",
};

export function flashMessage(code: string | undefined): string | null {
  return code && code in FLASH_MESSAGES ? FLASH_MESSAGES[code as Flash] : null;
}

const text = (formData: FormData, name: string) =>
  String(formData.get(name) ?? "");

const CHANNELS: ContactChannel[] = ["WhatsApp", "Appel", "E-mail"];

/** Enregistre une fiche ; envoie l'e-mail de confirmation si la case est cochée ET que c'est permis. */
export async function createClientCore(
  actor: StaffActor,
  formData: FormData,
  send: ConfirmationSender,
): Promise<ClientFormState> {
  const parsed = clientSchema().safeParse(readClientForm(formData));
  if (!parsed.success) {
    return {
      ok: false,
      message: "Vérifiez les champs signalés.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }
  const result = await registerClient(
    actor,
    parsed.data,
    { allowDuplicate: formData.get("allowDuplicate") === "on" },
    undefined,
  );
  if (!result.ok) {
    return {
      ok: false,
      message:
        "Ce numéro est déjà enregistré. S'il s'agit d'un autre service pour le même client, enregistrez quand même.",
      duplicates: result.duplicates.map((client) => ({
        name: `${client.firstName} ${client.lastName}`,
        service: client.serviceName,
        servedOn: client.servedOn.toISOString().slice(0, 10),
      })),
    };
  }
  const id = result.client.id;
  if (formData.get("sendEmail") !== "on" || !result.client.email) {
    return { ok: true, message: "Fiche enregistrée.", id, flash: "created" };
  }
  const mail = await sendConfirmationEmail(actor, id, send);
  return mail.ok
    ? {
        ok: true,
        message: "Fiche enregistrée, e-mail envoyé.",
        id,
        flash: "created_email_sent",
      }
    : {
        ok: true,
        message: `Fiche enregistrée. ${mail.message}`,
        id,
        flash: "created_email_failed",
      };
}

/** Modifie une fiche (identifiant dans le champ caché « clientId »). */
export async function updateClientCore(
  actor: StaffActor,
  formData: FormData,
): Promise<ClientFormState> {
  const id = text(formData, "clientId");
  if (!isClientId(id))
    return { ok: false, message: "Cette fiche est introuvable." };
  const parsed = clientSchema().safeParse(readClientForm(formData));
  if (!parsed.success) {
    return {
      ok: false,
      message: "Vérifiez les champs signalés.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }
  const result = await updateClient(actor, id, parsed.data);
  if (!result.ok) return { ok: false, message: result.message };
  return {
    ok: true,
    message:
      result.changed.length > 0
        ? "Modifications enregistrées."
        : "Aucune modification.",
    id,
    flash: "updated",
  };
}

/** « J'ai contacté le client » : note le contact (WhatsApp, appel ou e-mail). */
export async function contactCore(
  actor: StaffActor,
  formData: FormData,
): Promise<ActionResult> {
  const id = text(formData, "clientId");
  const channel = text(formData, "channel") as ContactChannel;
  if (!isClientId(id) || !CHANNELS.includes(channel)) {
    return fail("Cette fiche est introuvable.");
  }
  const result = await noteContact(actor, id, channel);
  if (!result.ok) return fail(result.message);
  return done(
    result.duplicate ? "Contact déjà noté à l'instant." : "Contact noté.",
  );
}

/** Envoie (ou renvoie) l'e-mail de confirmation. */
export async function emailCore(
  actor: StaffActor,
  formData: FormData,
  send: ConfirmationSender,
): Promise<ActionResult> {
  const id = text(formData, "clientId");
  if (!isClientId(id)) return fail("Cette fiche est introuvable.");
  const result = await sendConfirmationEmail(actor, id, send);
  if (!result.ok)
    return fail(result.message || EMAIL_REFUSAL_MESSAGES.disabled);
  return done(`E-mail envoyé à ${result.client.email}.`);
}

/** Envoie le reçu par e-mail (PDF joint) ; le numéro est attribué à la première émission. */
export async function receiptEmailCore(
  actor: StaffActor,
  formData: FormData,
  deps: { send: ReceiptSender; toPdf: (data: ReceiptData) => Promise<Buffer> },
): Promise<ActionResult> {
  const id = text(formData, "clientId");
  if (!isClientId(id)) return fail("Cette fiche est introuvable.");
  const result = await sendReceiptEmail(actor, id, deps);
  if (!result.ok) return fail(result.message);
  return done(
    `Reçu ${result.client.receiptNumber} envoyé à ${result.client.email}.`,
  );
}

/** Archive une fiche (motif obligatoire) : l'assistant n'a pas d'autre moyen de la retirer de sa liste. */
export async function archiveCore(
  actor: StaffActor,
  formData: FormData,
): Promise<ActionResult> {
  const id = text(formData, "clientId");
  if (!isClientId(id)) return fail("Cette fiche est introuvable.");
  const result = await setArchived(actor, id, true, text(formData, "reason"));
  return result.ok ? done("Fiche archivée.") : fail(result.message);
}

export async function restoreCore(
  actor: StaffActor,
  formData: FormData,
): Promise<ActionResult> {
  const id = text(formData, "clientId");
  if (!isClientId(id)) return fail("Cette fiche est introuvable.");
  const result = await setArchived(actor, id, false, "");
  return result.ok ? done("Fiche rétablie.") : fail(result.message);
}

/** Suppression définitive (administrateur seulement : la couche de données refuse tout autre rôle). */
export async function deleteCore(
  actor: StaffActor,
  formData: FormData,
): Promise<{ ok: boolean; message: string; deletedLabel?: string }> {
  const id = text(formData, "clientId");
  if (!isClientId(id))
    return { ok: false, message: "Cette fiche est introuvable." };
  const result = await deleteClient(actor, id);
  if (!result.ok) return { ok: false, message: result.message };
  return {
    ok: true,
    message: "Fiche supprimée.",
    deletedLabel: `${result.deleted.firstName} ${result.deleted.lastName}`,
  };
}
