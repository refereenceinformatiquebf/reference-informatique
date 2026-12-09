"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconChip } from "@/components/ui/section";
import { IconWhatsapp } from "@/components/icons";
import { formatCalendarDate } from "@/lib/attestations/dates";
import { formatDate, formatMonthYear, formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { supportWhatsappLink } from "@/lib/support";
import { ORDER_STATUS_LABELS, QUOTE_STATUS_LABELS } from "@/lib/status-labels";
import { signOut } from "@/lib/actions/auth";
import { AccountOverview } from "@/components/account/account-overview";
import { nextAction, summarizeAccount } from "@/lib/account/summary";
import { PasswordForm, ProfileForm } from "./profile-forms";
import type {
  DeliveryStatus,
  OrderStatus,
  QuoteStatus,
} from "@/lib/generated/prisma/enums";

/** Les seuls champs dont l'espace a besoin : la page y passe les objets de la base, les fixtures de simples données. */
export type AccountProfile = {
  name: string;
  phone: string | null;
  email: string | null;
  createdAt: Date;
};
export type AccountAccess = {
  id: string;
  grantedAt: Date;
  isLicence: boolean;
  /** Page où l'achat s'ouvre (formation, licence Windows ou licence Mac). */
  href: string;
  product: { name: string; slug: string };
};
export type AccountOrder = {
  id: string;
  status: OrderStatus;
  createdAt: Date;
  quantity: number;
  amount: number;
  deliveryStatus: DeliveryStatus | null;
  product: { name: string; slug: string } | null;
  service: { name: string } | null;
};
export type AccountQuote = {
  id: string;
  status: QuoteStatus;
  createdAt: Date;
  service: { name: string };
};

export type AccountAttestation = {
  id: string;
  code: string;
  formation: string;
  duration: string | null;
  /** Jour de délivrance, AAAA-MM-JJ (jamais décalé par un fuseau). */
  issuedOn: string;
};

type Tab = "formations" | "commandes" | "devis" | "attestations" | "profil";

type Props = {
  profile: AccountProfile;
  /** Onglet affiché à l'arrivée (« profil » pour un compte tout juste créé). */
  defaultTab?: Tab;
  access: AccountAccess[];
  orders: AccountOrder[];
  quotes: AccountQuote[];
  /** Attestations de participation valides du client (l'onglet n'existe que s'il y en a). */
  attestations?: AccountAttestation[];
};

const DELIVERY_LABELS = {
  A_PREPARER: "en préparation",
  EN_LIVRAISON: "en cours de livraison",
  LIVREE: "remise",
} as const;

export function EspaceClientTabs({
  profile,
  defaultTab = "formations",
  access,
  orders,
  quotes,
  attestations = [],
}: Props) {
  const [tab, setTab] = useState<Tab>(
    defaultTab === "attestations" && attestations.length === 0
      ? "formations"
      : defaultTab,
  );
  const listRef = useRef<HTMLDivElement>(null);
  // Sur un petit écran la liste d'onglets défile : l'onglet actif reste visible
  // (défilement horizontal de la liste seulement, jamais de la page).
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[data-state="active"]');
    if (!list || !active) return;
    const left =
      active.getBoundingClientRect().left -
      list.getBoundingClientRect().left +
      list.scrollLeft;
    const target = left - (list.clientWidth - active.offsetWidth) / 2;
    list.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [tab]);
  return (
    <>
      <AccountOverview
        className="mt-8"
        summary={summarizeAccount({ access, orders, quotes })}
        action={nextAction({ access, orders })}
        onSelect={setTab}
      />
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as Tab)}
        className="mt-8"
      >
        <TabsList ref={listRef} aria-label="Sections de votre espace">
          <TabsTrigger value="formations">
            Mes formations ({access.length})
          </TabsTrigger>
          <TabsTrigger value="commandes">
            Mes commandes ({orders.length})
          </TabsTrigger>
          <TabsTrigger value="devis">Mes devis ({quotes.length})</TabsTrigger>
          {attestations.length > 0 ? (
            <TabsTrigger value="attestations">
              Mes attestations ({attestations.length})
            </TabsTrigger>
          ) : null}
          <TabsTrigger value="profil">Mon profil</TabsTrigger>
        </TabsList>

        {attestations.length > 0 ? (
          <TabsContent value="attestations">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {attestations.map((item) => (
                <div
                  key={item.id}
                  className="border-line bg-paper flex flex-col rounded-lg border p-5"
                >
                  <IconChip name="certificat" size={44} />
                  <h3 className="font-display text-ink mt-4 text-[1.25rem] leading-tight">
                    {item.formation}
                  </h3>
                  <p className="text-ink-faint mt-1.5 text-xs">
                    Délivrée le {formatCalendarDate(item.issuedOn)}
                    {item.duration ? ` · ${item.duration}` : ""}
                  </p>
                  <p className="text-ink-soft tabular mt-1 text-xs">
                    Code : {item.code}
                  </p>
                  <div className="mt-5 flex flex-col gap-2">
                    <Button asChild className="w-full">
                      <a href={`/api/attestations/${item.code}/pdf?download=1`}>
                        Télécharger (PDF)
                      </a>
                    </Button>
                    <Button asChild variant="outline" className="w-full">
                      <Link href={`/verification/${item.code}`}>
                        Page de vérification
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>
        ) : null}

        <TabsContent value="formations">
          {access.length === 0 ? (
            <EmptyState
              icon="formation"
              title="Aucune formation pour le moment"
              message="Vos formations en ligne apparaissent ici dès que le paiement est confirmé. Une clé USB commandée se retrouve dans « Mes commandes »."
              ctaHref="/boutique"
              ctaLabel="Découvrir la boutique"
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {access.map((item) => (
                <div
                  key={item.id}
                  className="border-line bg-paper flex flex-col rounded-lg border p-5"
                >
                  <IconChip
                    name={item.isLicence ? "cadenas" : "formation"}
                    size={44}
                  />
                  <h3 className="font-display text-ink mt-4 text-[1.25rem] leading-tight">
                    {item.product.name}
                  </h3>
                  <p className="text-ink-faint mt-1.5 text-xs">
                    Activé le {formatDate(item.grantedAt)}
                  </p>
                  <Button asChild className="mt-5 w-full">
                    <Link href={item.href}>
                      {item.isLicence
                        ? "Accéder à ma licence"
                        : "Accéder à mon contenu"}
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="commandes">
          {orders.length === 0 ? (
            <EmptyState
              icon="panier"
              title="Aucune commande pour le moment"
              message="Vos commandes et leur état s'affichent ici."
              ctaHref="/boutique"
              ctaLabel="Découvrir la boutique"
            />
          ) : (
            <div className="flex flex-col gap-3">
              {orders.map((order) => {
                const status = ORDER_STATUS_LABELS[order.status];
                const label = order.product?.name ?? order.service?.name ?? "—";
                const canResume =
                  order.status === "EN_ATTENTE" && order.product !== null;
                return (
                  <div
                    key={order.id}
                    className="border-line bg-paper flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-ink text-[0.9375rem] font-medium">
                        {label}
                      </p>
                      <p className="text-ink-faint tabular mt-0.5 text-xs">
                        {formatDate(order.createdAt)} ·{" "}
                        {order.quantity > 1 ? `${order.quantity} × · ` : ""}
                        {formatPrice(order.amount)}
                      </p>
                      {order.status === "PAYE" && order.deliveryStatus ? (
                        <p className="text-ink-soft mt-1 text-xs">
                          Livraison de votre clé :{" "}
                          <strong className="text-ink font-medium">
                            {DELIVERY_LABELS[order.deliveryStatus]}
                          </strong>
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {order.status === "PAYE" ? (
                        <Button asChild size="sm" variant="ghost">
                          <a href={`/api/recu/${order.id}?download=1`}>
                            Reçu (PDF)
                          </a>
                        </Button>
                      ) : null}
                      {canResume ? (
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/commande/${order.product!.slug}`}>
                            Reprendre la commande
                          </Link>
                        </Button>
                      ) : null}
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="devis">
          {quotes.length === 0 ? (
            <EmptyState
              icon="devis"
              title="Aucune demande de devis"
              message="Les devis que vous demandez apparaissent ici avec leur avancement."
              ctaHref="/services"
              ctaLabel="Voir nos services"
            />
          ) : (
            <div className="flex flex-col gap-3">
              {quotes.map((quote) => {
                const status = QUOTE_STATUS_LABELS[quote.status];
                return (
                  <div
                    key={quote.id}
                    className="border-line bg-paper flex items-center justify-between gap-4 rounded-lg border p-4"
                  >
                    <div>
                      <p className="text-ink text-[0.9375rem] font-medium">
                        {quote.service.name}
                      </p>
                      <p className="text-ink-faint mt-0.5 text-xs">
                        Demandé le {formatDate(quote.createdAt)}
                      </p>
                    </div>
                    <Badge variant={status.variant}>{status.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="profil">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="border-line bg-paper rounded-lg border p-6">
              <div className="flex items-center gap-4">
                <div className="bg-brand text-brand-contrast font-display flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-2xl">
                  {profile.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-ink truncate text-[1.375rem] leading-tight">
                    {profile.name}
                  </p>
                  <p className="text-ink-faint mt-1 text-xs">
                    Membre depuis {formatMonthYear(profile.createdAt)}
                  </p>
                </div>
              </div>
              <div className="mt-6">
                <ProfileForm
                  name={profile.name}
                  phone={profile.phone}
                  email={profile.email}
                />
              </div>
            </div>

            <div className="border-line bg-paper rounded-lg border p-6">
              <h3 className="font-display text-ink text-[1.25rem] leading-tight">
                Mot de passe
              </h3>
              <div className="mt-4">
                <PasswordForm />
              </div>
            </div>

            <div className="border-line bg-paper flex flex-col gap-3 rounded-lg border p-6 sm:flex-row sm:items-center sm:justify-between lg:col-span-2">
              <Button asChild variant="whatsapp">
                <a
                  href={(access.some((item) => item.isLicence)
                    ? supportWhatsappLink
                    : whatsappLink)(
                    "Bonjour, j'ai besoin d'aide avec mon espace.",
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <IconWhatsapp size={18} />
                  Contacter le support
                </a>
              </Button>
              <form action={signOut}>
                <Button variant="ghost" type="submit" className="w-full">
                  Se déconnecter
                </Button>
              </form>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}

function EmptyState({
  icon,
  title,
  message,
  ctaHref,
  ctaLabel,
}: {
  icon: "formation" | "panier" | "devis";
  title: string;
  message: string;
  ctaHref: string;
  ctaLabel: string;
}) {
  return (
    <div className="border-line bg-paper flex flex-col items-center gap-4 rounded-lg border border-dashed p-10 text-center">
      <IconChip name={icon} size={52} />
      <div>
        <p className="font-display text-ink text-[1.25rem] leading-tight">
          {title}
        </p>
        <p className="text-ink-soft mt-1.5 text-sm">{message}</p>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href={ctaHref}>{ctaLabel}</Link>
      </Button>
    </div>
  );
}
