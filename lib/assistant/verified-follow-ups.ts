import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma/client";
import { syncSaspayOrder } from "@/lib/payments/saspay-sync";
import {
  checkPayments,
  type CheckableOrder,
  type PaymentCheckOptions,
} from "./payment-check";
import {
  listDueOrders,
  toAssistantRows,
  type AssistantOrderRow,
} from "./queries";
import { sortFollowUps } from "./rules";

/**
 * Commandes à relancer APRÈS vérification du paiement auprès de SasPay. Vit à part de
 * lib/assistant/queries.ts (la lecture des commandes de l'assistant ne touche jamais à une session de
 * paiement : un test le verrouille) : ici seulement, et seulement côté serveur, on interroge la
 * passerelle. Rien de ce module n'est renvoyé tel quel à l'écran : les lignes passent par toAssistantRows.
 */

type Db = Pick<typeof prisma, "order">;

export type VerifiedFollowUps = {
  rows: AssistantOrderRow[];
  /** Commandes que la passerelle venait de confirmer payées : retirées de la liste. */
  recovered: number;
  /** Commandes dont le paiement n'a pas pu être vérifié (passerelle injoignable) : non montrées. */
  unverified: number;
};

/** Vérificateur : renvoie true si la commande est payée à l'issue de l'appel, lève si la passerelle ne répond pas. */
type Verifier = (order: CheckableOrder) => Promise<boolean>;

const OPEN_TTL_MS = 60_000;
const recentlyOpen = new Map<string, number>();

/**
 * Interroge SasPay, mais pas plus d'une fois par minute pour une même commande encore impayée :
 * recharger la page ne doit pas multiplier les appels (limite SasPay : 300 par minute). Une commande
 * payée passe à « payé » (e-mails du client compris) : syncSaspayOrder est idempotent.
 */
const gatewayVerifier: Verifier = async (order) => {
  const until = recentlyOpen.get(order.id);
  if (until && until > Date.now()) return false;
  const paid = await syncSaspayOrder({
    id: order.id,
    amount: order.amount,
    providerSessionId: order.providerSessionId,
  });
  if (!paid) recentlyOpen.set(order.id, Date.now() + OPEN_TTL_MS);
  return paid;
};

/**
 * La liste « À relancer », après s'être assuré que le client n'a pas payé : chaque commande en ligne
 * est vérifiée auprès de SasPay. Payée → retirée (et la commande passe à « payé ») ; vérification
 * impossible → non montrée tant qu'on n'est pas sûr (comptée dans `unverified`, la page le dit).
 */
export async function listVerifiedFollowUps(
  now: Date = new Date(),
  db: Db = prisma,
  verify: Verifier = gatewayVerifier,
  options?: PaymentCheckOptions,
): Promise<VerifiedFollowUps> {
  const due = await listDueOrders(now, db);
  const checks = await checkPayments(due, verify, options);
  const open = due.filter((order) => checks.get(order.id) === "open");
  const states = due.map((order) => checks.get(order.id));
  return {
    rows: sortFollowUps(await toAssistantRows(open)),
    recovered: states.filter((state) => state === "paid").length,
    unverified: states.filter((state) => state === "unknown").length,
  };
}

/** La même, vérifiée auprès de SasPay : une seule vérification par requête. */
export const getVerifiedFollowUps = cache(async () => listVerifiedFollowUps());
