import { notFound } from "next/navigation";
import { OrderProgress } from "@/components/checkout/order-progress";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/section";
import { Icon } from "@/components/icons/icon-by-key";
import {
  orderProgress,
  type ProgressDelivery,
  type ProgressOrderStatus,
} from "@/lib/checkout/progress";

type Case = {
  id: string;
  status: ProgressOrderStatus;
  title: string;
  body: string;
  isKey?: boolean;
  deliveryStatus?: ProgressDelivery;
  tone: "success" | "warning";
  actions: string[];
};

const CASES: Case[] = [
  {
    id: "attente",
    status: "EN_ATTENTE",
    title: "Paiement en cours de vérification",
    body: "Si vous venez de payer, la confirmation peut prendre quelques instants : cette page se met à jour toute seule.",
    tone: "warning",
    actions: ["Actualiser", "Reprendre mon paiement"],
  },
  {
    id: "paye",
    status: "PAYE",
    title: "Paiement confirmé, merci !",
    body: "Pack de Formations Complètes : votre achat est prêt.",
    tone: "success",
    actions: ["Accéder à mon achat"],
  },
  {
    id: "cle",
    status: "PAYE",
    title: "Paiement confirmé, merci !",
    body: "Votre clé USB vous est livrée gratuitement sous 24 à 48 h.",
    isKey: true,
    deliveryStatus: "EN_LIVRAISON",
    tone: "success",
    actions: ["Voir mes commandes"],
  },
  {
    id: "echoue",
    status: "ECHOUE",
    title: "Paiement non abouti",
    body: "Cette commande est clôturée. Vous pouvez en passer une nouvelle depuis la boutique.",
    tone: "warning",
    actions: ["Voir la boutique"],
  },
  {
    id: "rembourse",
    status: "REMBOURSE",
    title: "Commande remboursée",
    body: "Cette commande est clôturée.",
    tone: "warning",
    actions: ["Voir la boutique"],
  },
];

/**
 * Les états de la page de retour de paiement (même gabarit que
 * /commande/retour) avec la frise, sans base de données ni commande réelle.
 * Exclue de la production.
 */
export default async function CommandeEtatsFixture({
  searchParams,
}: {
  searchParams: Promise<{ etat?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { etat } = await searchParams;
  const shown = CASES.filter((item) => !etat || item.id === etat);

  return (
    <div className="divide-line divide-y">
      {shown.map((item) => (
        <Container key={item.id} className="max-w-lg py-14 text-center">
          <span
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
              item.tone === "success"
                ? "bg-success-bg text-success-text"
                : "bg-warning-bg text-warning-text"
            }`}
          >
            <Icon
              name={item.tone === "success" ? "verifie" : "horloge"}
              size={34}
            />
          </span>
          <h1 className="text-ink mt-6 text-[2rem] leading-[1.1] sm:text-[2.5rem]">
            {item.title}
          </h1>
          <p className="text-ink-soft mt-4 text-[1.0625rem] leading-relaxed">
            {item.body}
          </p>
          <OrderProgress
            steps={orderProgress(item.status, {
              isKey: item.isKey,
              deliveryStatus: item.deliveryStatus,
            })}
            className="mt-8"
          />
          <div className="mt-8 flex flex-col items-stretch gap-3">
            {item.actions.map((label, index) => (
              <Button
                key={label}
                size="lg"
                variant={index === 0 ? "primary" : "outline"}
                type="button"
                disabled
              >
                {label}
              </Button>
            ))}
          </div>
        </Container>
      ))}
    </div>
  );
}
