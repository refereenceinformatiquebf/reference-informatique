"use server";

import { revalidatePath } from "next/cache";
import { requireAssistant } from "@/lib/auth/dal";
import { type ActionResult } from "@/lib/admin/action";
import {
  sendWhatsappClientConfirmation,
  sendWhatsappClientReceipt,
} from "@/lib/email/send";
import { generateReceiptPdf } from "@/lib/receipts/pdf";
import {
  archiveCore,
  contactCore,
  createClientCore,
  emailCore,
  receiptEmailCore,
  restoreCore,
  updateClientCore,
  type ClientFormState,
} from "@/lib/whatsapp-clients/actions-core";
import type { StaffActor } from "@/lib/whatsapp-clients/server";

/**
 * Actions de l'assistant sur SES clients WhatsApp. Chacune commence par `requireAssistant()` ;
 * la propriété de la fiche est ensuite revérifiée par la couche de données (l'assistant ne peut
 * ni lire ni modifier la fiche d'un autre). Aucune action de suppression : l'assistant archive.
 */

type Assistant = Awaited<ReturnType<typeof requireAssistant>>;

const asActor = (profile: Assistant): StaffActor => ({
  id: profile.id,
  email: profile.email,
  name: profile.name,
  role: "ASSISTANT",
});

function refresh() {
  revalidatePath("/assistant", "layout");
  // Le propriétaire voit l'activité dans son administration.
  revalidatePath("/admin/clients-whatsapp", "layout");
  revalidatePath("/admin/equipe");
  revalidatePath("/admin");
}

export async function createClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const assistant = await requireAssistant();
  const result = await createClientCore(
    asActor(assistant),
    formData,
    sendWhatsappClientConfirmation,
  );
  if (result?.ok) refresh();
  return result;
}

export async function updateClientAction(
  _state: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const assistant = await requireAssistant();
  const result = await updateClientCore(asActor(assistant), formData);
  if (result?.ok) refresh();
  return result;
}

export async function markContactedAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const result = await contactCore(asActor(assistant), formData);
  if (result?.ok) refresh();
  return result;
}

export async function sendClientEmailAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const result = await emailCore(
    asActor(assistant),
    formData,
    sendWhatsappClientConfirmation,
  );
  if (result?.ok) refresh();
  return result;
}

export async function sendClientReceiptAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const result = await receiptEmailCore(asActor(assistant), formData, {
    send: sendWhatsappClientReceipt,
    toPdf: generateReceiptPdf,
  });
  if (result?.ok) refresh();
  return result;
}

export async function archiveClientAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const result = await archiveCore(asActor(assistant), formData);
  if (result?.ok) refresh();
  return result;
}

export async function restoreClientAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const assistant = await requireAssistant();
  const result = await restoreCore(asActor(assistant), formData);
  if (result?.ok) refresh();
  return result;
}
