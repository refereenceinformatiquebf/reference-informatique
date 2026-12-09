import { notFound } from "next/navigation";
import { Container, Eyebrow } from "@/components/ui/section";
import {
  EspaceClientTabs,
  type AccountAccess,
  type AccountOrder,
  type AccountQuote,
} from "@/app/espace-client/espace-client-tabs";

const day = (n: number) => new Date(2026, 10, n);

const FORMATION: AccountAccess = {
  id: "a1",
  grantedAt: day(20),
  isLicence: false,
  href: "/espace-client/formations/pack-formations-completes-office-ia",
  product: {
    name: "Pack de Formations Complètes : Excel, Word, PowerPoint, Access et IA",
    slug: "pack-formations-completes-office-ia",
  },
};
const WINDOWS: AccountAccess = {
  id: "a2",
  grantedAt: day(25),
  isLicence: true,
  href: "/espace-client/licences/pack-activation-windows11et10-et-office365-a-vie",
  product: {
    name: "Pack Activation Windows 10/11 + Office 365 à vie",
    slug: "pack-activation-windows11et10-et-office365-a-vie",
  },
};
const MAC: AccountAccess = {
  id: "a3",
  grantedAt: day(28),
  isLicence: true,
  href: "/espace-client/licences-mac/pack-activation-office-2024-mac-a-vie",
  product: {
    name: "Pack Activation Office 2024 Mac à vie",
    slug: "pack-activation-office-2024-mac-a-vie",
  },
};

const ORDERS: AccountOrder[] = [
  {
    id: "o1",
    status: "EN_ATTENTE",
    createdAt: day(29),
    quantity: 1,
    amount: 9900,
    deliveryStatus: null,
    product: {
      name: "Pack Prise de Parole en Public",
      slug: "prise-de-parole-en-public",
    },
    service: null,
  },
  {
    id: "o2",
    status: "PAYE",
    createdAt: day(25),
    quantity: 1,
    amount: 4000,
    deliveryStatus: null,
    product: { name: WINDOWS.product.name, slug: WINDOWS.product.slug },
    service: null,
  },
  {
    id: "o3",
    status: "PAYE",
    createdAt: day(20),
    quantity: 1,
    amount: 9900,
    deliveryStatus: "EN_LIVRAISON",
    product: { name: "Pack de Formations Complètes (clé USB)", slug: "cle" },
    service: null,
  },
];

const QUOTES: AccountQuote[] = [
  {
    id: "q1",
    status: "EN_DISCUSSION",
    createdAt: day(22),
    service: { name: "Conception de site web" },
  },
  {
    id: "q2",
    status: "ACCEPTE",
    createdAt: day(3),
    service: { name: "Maintenance et support" },
  },
];

const ATTESTATIONS = [
  {
    id: "a1",
    code: "RI-2026-K7M3QX",
    formation: "Excel de A à Z",
    duration: "20 heures",
    issuedOn: "2026-10-02",
  },
  {
    id: "a2",
    code: "RI-2026-P4N8TD",
    formation:
      "Pack de Formations Complètes : Excel, Word, PowerPoint, Access et IA",
    duration: null,
    issuedOn: "2026-08-20",
  },
];

type Etat = "plein" | "vide" | "mac" | "attente" | "attestations";

/**
 * L'espace client avec de fausses données (aucune connexion, aucune base).
 * ?etat=plein | vide | mac (dernier achat = licence Mac) | attente |
 * attestations (onglet des attestations). Exclue de la production.
 */
export default async function EspaceClientFixture({
  searchParams,
}: {
  searchParams: Promise<{ etat?: string; onglet?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { etat: raw, onglet } = await searchParams;
  const etat: Etat =
    raw === "vide" ||
    raw === "mac" ||
    raw === "attente" ||
    raw === "attestations"
      ? raw
      : "plein";

  const access =
    etat === "vide"
      ? []
      : etat === "mac"
        ? [FORMATION, WINDOWS, MAC]
        : [FORMATION, WINDOWS];
  const orders =
    etat === "vide"
      ? []
      : etat === "plein" || etat === "mac" || etat === "attestations"
        ? ORDERS.filter((order) => order.status !== "EN_ATTENTE")
        : ORDERS;
  const quotes = etat === "vide" ? [] : QUOTES;
  const tab =
    etat === "attestations"
      ? "attestations"
      : onglet === "commandes" || onglet === "devis" || onglet === "profil"
        ? onglet
        : "formations";

  return (
    <div className="py-10 sm:py-14">
      <Container className="max-w-4xl">
        <Eyebrow>Mon espace</Eyebrow>
        <h1 className="text-ink mt-3 text-[2rem] leading-[1.1] sm:text-[2.5rem]">
          Bonjour, Aïcha
        </h1>
        <p className="text-ink-soft mt-2 text-[1rem] leading-relaxed">
          Retrouvez ici vos formations, vos commandes et vos demandes de devis.
        </p>
        <EspaceClientTabs
          profile={{
            name: "Aïcha Traoré",
            phone: "+226 70 00 00 00",
            email: "aicha@exemple.com",
            createdAt: day(1),
          }}
          defaultTab={tab}
          access={access}
          orders={orders}
          quotes={quotes}
          attestations={etat === "attestations" ? ATTESTATIONS : []}
        />
      </Container>
    </div>
  );
}
