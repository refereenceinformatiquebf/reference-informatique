"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import {
  sendWhatsappClientConfirmation,
  sendWhatsappClientReceipt,
} from "@/lib/email/send";
import { generateReceiptPdf } from "@/lib/receipts/pdf";
import {
  archiveCore,
  contactCore,
  createClientCore,
  deleteCore,
  emailCore,
  receiptEmailCore,
  restoreCore,
  updateClientCore,
  type ClientFormState,
} from "@/lib/whatsapp-clients/actions-core";
import {
  setEmailsEnabled,
  type StaffActor,
} from "@/lib/whatsapp-clients/server";

/**
 * Actions de l'administrateur sur la base « Clients WhatsApp » : toutes les fiches, tous les
 * assistants. Chacune commence par `requireAdmin()` et laisse une trace dans le journal d'audit.
 */

type Admin = Awaited<ReturnType<typeof requireAdmin>>;

const asActor = (profile: Admin): StaffActor => ({
  id: profile.id,
  email: profile.email,
  name: profile.name,
  role: "ADMIN",
});

const clientId = (formData: FormData) => String(formData.get("clientId") ?? "");

function refresh() {
  revalidatePath("/admin/clients-whatsapp", "layout");
  revalidatePath("/admin/equipe");
  revalidatePath("/admin");
  revalidatePath("/assistant", "layout");
}

export async function createAdminClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const admin = await requireAdmin();
  const result = await createClientCore(
    asActor(admin),
    formData,
    sendWhatsappClientConfirmation,
  );
  if (result?.ok) {
    await audit(
      admin,
      "whatsapp_client.create",
      "whatsapp_client",
      result.id ?? null,
      "Fiche enregistrée par l'administrateur",
    );
    refresh();
  }
  return result;
}

export async function updateAdminClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const admin = await requireAdmin();
  const result = await updateClientCore(asActor(admin), formData);
  if (result?.ok) {
    await audit(
      admin,
      "whatsapp_client.update",
      "whatsapp_client",
      result.id ?? null,
      result.message,
    );
    refresh();
  }
  return result;
}

export async function markContactedAdminAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const result = await contactCore(asActor(admin), formData);
  if (result?.ok) refresh();
  return result;
}

export async function sendClientEmailAdminAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const result = await emailCore(
    asActor(admin),
    formData,
    sendWhatsappClientConfirmation,
  );
  if (result?.ok) {
    await audit(
      admin,
      "whatsapp_client.send_email",
      "whatsapp_client",
      clientId(formData),
      result.message,
    );
    refresh();
  }
  return result;
}

export async function sendClientReceiptAdminAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const result = await receiptEmailCore(asActor(admin), formData, {
    send: sendWhatsappClientReceipt,
    toPdf: generateReceiptPdf,
  });
  if (result?.ok) {
    await audit(
      admin,
      "whatsapp_client.send_receipt",
      "whatsapp_client",
      clientId(formData),
      result.message,
    );
    refresh();
  }
  return result;
}

export async function archiveClientAdminAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const result = await archiveCore(asActor(admin), formData);
  if (result?.ok) {
    await audit(
      admin,
      "whatsapp_client.archive",
      "whatsapp_client",
      clientId(formData),
      String(formData.get("reason") ?? "").slice(0, 200),
    );
    refresh();
  }
  return result;
}

export async function restoreClientAdminAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const result = await restoreCore(asActor(admin), formData);
  if (result?.ok) {
    await audit(
      admin,
      "whatsapp_client.restore",
      "whatsapp_client",
      clientId(formData),
      "Fiche rétablie",
    );
    refresh();
  }
  return result;
}

/** Suppression définitive d'une fiche et de son historique : l'administrateur seulement. */
export async function deleteClientAdminAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const result = await deleteCore(asActor(admin), formData);
  if (!result.ok) return fail(result.message);
  await audit(
    admin,
    "whatsapp_client.delete",
    "whatsapp_client",
    clientId(formData),
    `Fiche de ${result.deletedLabel ?? "client"} supprimée`,
  );
  refresh();
  return done("Fiche supprimée.");
}

/**
 * Interrupteur du propriétaire : l'e-mail aux clients (confirmation ET reçu). Éteint par défaut,
 * il n'est allumé qu'après relecture du message dans l'aperçu.
 */
export async function setClientEmailsEnabledAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const enabled = formData.get("enabled") === "on";
  await setEmailsEnabled(enabled, admin.email ?? null);
  await audit(
    admin,
    enabled ? "whatsapp_client.emails_on" : "whatsapp_client.emails_off",
    "site_setting",
    "whatsapp_clients_email_enabled",
    enabled
      ? "Envoi d'e-mails aux clients activé"
      : "Envoi d'e-mails aux clients éteint",
  );
  refresh();
  return done(enabled ? "Envoi d'e-mails activé." : "Envoi d'e-mails éteint.");
}
