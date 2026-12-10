/**
 * Avant de mettre une commande dans « À relancer », on s'assure que le client n'a pas payé : on
 * interroge la passerelle de paiement (SasPay) au lieu de se fier à l'état de notre base, qui peut
 * avoir quelques minutes de retard (webhook perdu ou pas encore arrivé). Pure : aucune base, aucun
 * réseau ; le vérificateur réel est INJECTÉ (voir lib/assistant/queries.ts), ce qui la rend testable.
 *
 * Résultat par commande :
 *  - « paid »    : la passerelle confirme le paiement (la commande est passée à « payé ») : à RETIRER ;
 *  - « open »    : réellement pas payée (ou paiement géré par nous, sans passerelle) : à relancer ;
 *  - « unknown » : impossible de vérifier (passerelle injoignable, trop lente, trop de commandes) :
 *                  on ne la montre PAS tant qu'on n'est pas sûr, et la page le dit.
 */
export type PaymentCheck = "paid" | "open" | "unknown";

export type CheckableOrder = {
  id: string;
  amount: number;
  status: string;
  paymentProvider: string;
  providerSessionId: string | null;
};

export type PaymentCheckOptions = {
  /** Appels simultanés à la passerelle (sa limite est de 300 par minute). */
  concurrency?: number;
  /** Au-delà, la vérification est abandonnée : « unknown ». */
  timeoutMs?: number;
  /** Commandes vérifiées au plus ; les suivantes restent « unknown » (jamais de rafale illimitée). */
  max?: number;
};

const UNPAID = new Set(["EN_ATTENTE", "ECHOUE"]);

/** Une commande en ligne non payée a une session chez la passerelle : elle seule fait foi. */
export function needsGatewayCheck(order: CheckableOrder): boolean {
  return (
    order.paymentProvider === "SASPAY" &&
    order.providerSessionId !== null &&
    UNPAID.has(order.status)
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("délai dépassé")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * `verify(order)` renvoie true si la commande est payée à l'issue de l'appel (c'est le sens de
 * syncSaspayOrder), false si elle ne l'est pas, et LÈVE une erreur si la passerelle ne répond pas.
 */
export async function checkPayments(
  orders: readonly CheckableOrder[],
  verify: (order: CheckableOrder) => Promise<boolean>,
  options: PaymentCheckOptions = {},
): Promise<Map<string, PaymentCheck>> {
  const { concurrency = 5, timeoutMs = 5000, max = 40 } = options;
  const result = new Map<string, PaymentCheck>();
  const queue: CheckableOrder[] = [];

  for (const order of orders) {
    if (!needsGatewayCheck(order)) {
      result.set(order.id, "open");
    } else if (queue.length >= max) {
      result.set(order.id, "unknown");
    } else {
      queue.push(order);
    }
  }

  let next = 0;
  const worker = async () => {
    while (next < queue.length) {
      const order = queue[next++];
      try {
        const paid = await withTimeout(verify(order), timeoutMs);
        result.set(order.id, paid ? "paid" : "open");
      } catch {
        result.set(order.id, "unknown");
      }
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.max(1, Math.min(concurrency, queue.length)) },
      worker,
    ),
  );
  return result;
}
