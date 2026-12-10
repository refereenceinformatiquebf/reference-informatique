import type { ClientView } from "@/lib/whatsapp-clients/rules";
import type { ClientFormValues } from "./client-form";

/**
 * Valeurs de départ d'une fiche neuve. Ce module n'est PAS un composant client : les pages serveur
 * peuvent l'appeler (une fonction définie dans un fichier "use client" ne le peut pas).
 */
export const EMPTY_CLIENT_VALUES = (today: string): ClientFormValues => ({
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  serviceName: "",
  amountPaid: "",
  servedOn: today,
  notes: "",
});

/** Valeurs de départ du formulaire d'une fiche existante (jour AAAA-MM-JJ, montant en chiffres). */
export function toFormValues(client: ClientView): ClientFormValues {
  return {
    id: client.id,
    firstName: client.firstName,
    lastName: client.lastName,
    phone: client.phone,
    email: client.email ?? "",
    serviceName: client.serviceName,
    amountPaid: client.amountPaid ? String(client.amountPaid) : "",
    servedOn: client.servedOn.toISOString().slice(0, 10),
    notes: client.notes ?? "",
  };
}
