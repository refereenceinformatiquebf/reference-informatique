/**
 * Frise de progression d'une commande (Commande → Paiement → Accès). Pure :
 * le statut vient toujours de la base, jamais de l'adresse.
 */

export type ProgressOrderStatus =
  "EN_ATTENTE" | "PAYE" | "ECHOUE" | "ANNULE" | "REMBOURSE";

export type ProgressDelivery = "A_PREPARER" | "EN_LIVRAISON" | "LIVREE";

/** done : franchie · current : en cours · todo : à venir · stopped : arrêtée ici. */
export type ProgressState = "done" | "current" | "todo" | "stopped";

export type ProgressStep = {
  key: "commande" | "paiement" | "acces";
  label: string;
  hint: string;
  state: ProgressState;
};

export function orderProgress(
  status: ProgressOrderStatus,
  options: { isKey?: boolean; deliveryStatus?: ProgressDelivery | null } = {},
): ProgressStep[] {
  const { isKey = false, deliveryStatus = null } = options;

  const payment: Pick<ProgressStep, "state" | "hint"> =
    status === "EN_ATTENTE"
      ? { state: "current", hint: "Confirmation en cours" }
      : status === "ECHOUE"
        ? { state: "stopped", hint: "Paiement non abouti" }
        : status === "ANNULE"
          ? { state: "stopped", hint: "Commande annulée" }
          : { state: "done", hint: "Paiement confirmé" };

  let access: Pick<ProgressStep, "state" | "hint">;
  if (status === "PAYE") {
    access = isKey
      ? deliveryStatus === "LIVREE"
        ? { state: "done", hint: "Clé remise" }
        : {
            state: "current",
            hint:
              deliveryStatus === "EN_LIVRAISON"
                ? "Clé en route"
                : "Clé en préparation",
          }
      : { state: "done", hint: "Accès prêt" };
  } else if (status === "REMBOURSE") {
    access = { state: "stopped", hint: "Commande remboursée" };
  } else {
    access = { state: "todo", hint: "Après le paiement" };
  }

  return [
    {
      key: "commande",
      label: "Commande",
      hint: "Enregistrée",
      state: "done",
    },
    { key: "paiement", label: "Paiement", ...payment },
    { key: "acces", label: isKey ? "Livraison" : "Accès", ...access },
  ];
}
