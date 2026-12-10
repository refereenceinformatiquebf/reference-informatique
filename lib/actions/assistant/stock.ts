"use server";

import { revalidatePath } from "next/cache";
import { requireAssistant } from "@/lib/auth/dal";
import { whatsappLinkTo } from "@/lib/site";
import { getClient } from "@/lib/whatsapp-clients/server";
import { isClientId } from "@/lib/whatsapp-clients/rules";
import { drawItem } from "@/lib/stock/server";
import {
  KIND_LABELS,
  clientMessage,
  isStockKind,
  type StockKind,
} from "@/lib/stock/rules";

/** Résultat d'un tirage : la valeur, le message prêt à envoyer et le lien WhatsApp. */
export type DrawState =
  | {
      ok: boolean;
      message: string;
      errors?: Record<string, string[]>;
      result?: {
        kind: StockKind;
        value: string;
        clientName: string | null;
        text: string;
        whatsappUrl: string | null;
        ficheId: string | null;
      };
    }
  | undefined;

/**
 * Prend la prochaine licence ou le prochain code du type choisi. Le client est FACULTATIF : l'assistant
 * peut simplement afficher la valeur, la copier et la donner lui-même (une de SES fiches WhatsApp, ou
 * un nom saisi, ne servent qu'à garder une trace et à personnaliser le message). Commence par
 * `requireAssistant()` ; le cloisonnement des fiches et le tirage atomique sont assurés par la couche
 * de données (lib/stock/server.ts).
 */
export async function drawStockAction(
  _state: DrawState,
  formData: FormData,
): Promise<DrawState> {
  const assistant = await requireAssistant();
  const actor = {
    id: assistant.id,
    email: assistant.email,
    name: assistant.name,
    role: "ASSISTANT" as const,
  };

  const kindRaw = String(formData.get("kind") ?? "");
  if (!isStockKind(kindRaw)) {
    return {
      ok: false,
      message: "Choisissez ce que vous envoyez.",
      errors: { kind: ["Choisissez un type."] },
    };
  }
  const kind = kindRaw;

  const ficheRaw = String(formData.get("ficheId") ?? "");
  let clientName: string | null = null;
  let clientPhone: string | null =
    String(formData.get("clientPhone") ?? "").trim() || null;
  let ficheId: string | null = null;
  let firstName: string | null = null;

  if (ficheRaw) {
    if (!isClientId(ficheRaw))
      return { ok: false, message: "Cette fiche est introuvable." };
    // Lecture filtrée par propriétaire : la fiche d'un autre assistant renvoie « introuvable ».
    const found = await getClient(actor, ficheRaw);
    if (!found) return { ok: false, message: "Cette fiche est introuvable." };
    ficheId = found.client.id;
    clientName = `${found.client.firstName} ${found.client.lastName}`;
    clientPhone = found.client.phone;
    firstName = found.client.firstName;
  } else {
    const typed = String(formData.get("clientName") ?? "")
      .replace(/\s+/g, " ")
      .trim();
    if (typed.length === 1) {
      return {
        ok: false,
        message: "Le nom du client est trop court.",
        errors: {
          clientName: ["Donnez le nom en entier, ou laissez le champ vide."],
        },
      };
    }
    clientName = typed || null;
    firstName = typed.split(" ")[0] || null;
  }

  const drawn = await drawItem(actor, {
    kind,
    clientName,
    clientPhone,
    whatsappClientId: ficheId,
  });
  if (!drawn.ok) return { ok: false, message: drawn.message };

  const text = clientMessage(kind, drawn.item.value, { firstName });
  revalidatePath("/assistant", "layout");
  // Le propriétaire suit la consommation du stock et l'activité de l'assistant.
  revalidatePath("/admin/licences-assistant");
  revalidatePath("/admin/equipe");
  return {
    ok: true,
    message: clientName
      ? `${KIND_LABELS[kind].short} attribué à ${clientName}.`
      : `${KIND_LABELS[kind].short} prêt : copiez-le et donnez-le à votre client.`,
    result: {
      kind,
      value: drawn.item.value,
      clientName,
      text,
      whatsappUrl: clientPhone ? whatsappLinkTo(clientPhone, text) : null,
      ficheId,
    },
  };
}
