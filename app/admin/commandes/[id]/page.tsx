import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminHeader,
  Facts,
  Panel,
  ResponsiveTable,
  StatusBadge,
  actionButtonClass,
} from "@/components/admin/ui";
import { sendReceiptEmailAction } from "@/lib/actions/admin/receipts";
import { AdminAction } from "@/components/admin/admin-action";
import { NoteForm } from "@/components/admin/note-form";
import { EmailForm } from "@/components/admin/email-form";
import { ManualEmailForm } from "@/components/admin/manual-email-form";
import { prisma } from "@/lib/prisma/client";
import { getProduct } from "@/lib/catalog/live";
import { formatDateTime, formatPrice, timeAgo } from "@/lib/format";
import { ORDER_STATUS_LABELS } from "@/lib/status-labels";
import { whatsappLinkTo } from "@/lib/site";
import { getClientEmail } from "@/lib/orders";
import { displayPhone } from "@/lib/phone";
import { reminderMessageForOrder } from "@/lib/checkout/reminder-message";
import {
  modeFromNote,
  recipientFromNote,
  wishFromNote,
} from "@/lib/key-order/rules";
import { buildManualEmailPrefill } from "@/lib/admin/manual-email";
import { isManualEmailConfigured } from "@/lib/email/manual-fallback";
import {
  cancelOrderAction,
  correctClientEmailAction,
  refundOrderAction,
  remindPaymentAction,
  resendPaymentEmailAction,
  saveOrderNoteAction,
  sendManualFallbackEmailAction,
  setDeliveryStatusAction,
  validateOrderManuallyAction,
  verifySaspayOrderAction,
} from "@/lib/actions/admin/orders";

export const metadata: Metadata = { title: "Commande" };
export const dynamic = "force-dynamic";

const DELIVERY = {
  A_PREPARER: { label: "À préparer", variant: "warning" },
  EN_LIVRAISON: { label: "En livraison", variant: "neutral" },
  LIVREE: { label: "Livrée", variant: "success" },
} as const;

export default async function AdminOrderDetailPage({
  params,
}: PageProps<"/admin/commandes/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      product: true,
      service: true,
      profile: true,
      createdBy: { select: { name: true, role: true } },
      payments: { orderBy: { createdAt: "asc" } },
      events: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) notFound();

  const catalogProduct = order.product
    ? await getProduct(order.product.slug)
    : null;
  const status = ORDER_STATUS_LABELS[order.status];
  const ref = order.id.slice(0, 8).toUpperCase();
  const physical =
    Boolean(order.deliveryStatus) || Boolean(order.shippingAddress);
  const shippingPhone = order.shippingPhone ?? order.profile.phone;
  // Jour de livraison voulu par le client (formulaire de la page de la clé), écrit dans la note.
  const wantedDay = wishFromNote(order.internalNote);
  const wantedMode = modeFromNote(order.internalNote);
  // Clé commandée pour un proche : on écrit et on remet à LUI, le client reste l'acheteur.
  const recipient = recipientFromNote(order.internalNote);
  const now = new Date();
  const pendingSince = now.getTime() - order.createdAt.getTime();
  const pendingLong = pendingSince > 24 * 60 * 60 * 1000;
  const manualPrefill =
    order.status === "PAYE" ? await buildManualEmailPrefill(order.id) : null;
  const unpaid = order.status === "EN_ATTENTE" || order.status === "ECHOUE";
  const reminderMessage = unpaid
    ? reminderMessageForOrder(order, {
        email: await getClientEmail(order.profile),
        delivery: catalogProduct?.delivery,
      })
    : null;

  return (
    <>
      <AdminHeader
        back={{ href: "/admin/commandes", label: "Commandes" }}
        title={`Commande ${ref}`}
        subtitle={
          <>
            Créée le {formatDateTime(order.createdAt)}
            {order.manual
              ? order.createdBy?.role === "ASSISTANT"
                ? ` par l'assistant ${order.createdBy.name}`
                : " par l'équipe"
              : ""}
            {order.paidAt ? ` · payée le ${formatDateTime(order.paidAt)}` : ""}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge label={status.label} variant={status.variant} />
            {order.status === "EN_ATTENTE" ? (
              <StatusBadge
                label={`En attente ${timeAgo(order.createdAt, now)}`}
                variant={pendingLong ? "danger" : "warning"}
              />
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Panel title="Actions">
            <div className="flex flex-wrap items-start gap-3">
              {order.status === "EN_ATTENTE" ? (
                <>
                  {order.paymentProvider === "SASPAY" &&
                  order.providerSessionId ? (
                    <AdminAction
                      action={verifySaspayOrderAction}
                      hidden={{ orderId: order.id }}
                      label="Vérifier auprès de SasPay"
                      variant="primary"
                    />
                  ) : null}
                  <AdminAction
                    action={validateOrderManuallyAction}
                    hidden={{ orderId: order.id }}
                    label="Valider le paiement"
                    variant={
                      order.paymentProvider === "SASPAY" ? "outline" : "primary"
                    }
                    confirm={{
                      title: "Valider le paiement à la main",
                      description:
                        "À utiliser quand l'argent est bien arrivé en dehors du site (Mobile Money direct, espèces, WhatsApp). Le client reçoit son accès et un email de confirmation.",
                      confirmLabel: "Valider le paiement",
                    }}
                  />
                  {order.paymentProvider === "SASPAY" ? (
                    <AdminAction
                      action={remindPaymentAction}
                      hidden={{ orderId: order.id }}
                      label={
                        order.reminderSentAt
                          ? "Relancer à nouveau le paiement"
                          : "Relancer le paiement"
                      }
                      variant="outline"
                      confirm={{
                        title: "Relancer le client ?",
                        description:
                          "Le client reçoit un email avec un lien pour reprendre son paiement en un clic. Si le paiement avait en réalité abouti, la commande passe simplement à « payée ».",
                        confirmLabel: "Envoyer la relance",
                      }}
                    />
                  ) : null}
                  <AdminAction
                    action={cancelOrderAction}
                    hidden={{ orderId: order.id }}
                    label="Annuler la commande"
                    variant="ghost"
                    confirm={{
                      title: "Annuler cette commande ?",
                      description:
                        "La commande n'est pas payée : elle sera simplement clôturée. Une page de paiement encore ouverte ne sera plus utilisable.",
                      confirmLabel: "Annuler la commande",
                      reasonLabel: "Motif (facultatif)",
                    }}
                  />
                </>
              ) : null}

              {order.status === "PAYE" ? (
                <>
                  <AdminAction
                    action={resendPaymentEmailAction}
                    hidden={{ orderId: order.id }}
                    label="Renvoyer le lien d'accès au client"
                  />
                  <AdminAction
                    action={refundOrderAction}
                    hidden={{ orderId: order.id }}
                    label="Rembourser"
                    variant="danger"
                    confirm={{
                      title: "Marquer cette commande comme remboursée",
                      description:
                        "L'accès du client à ce produit est retiré. Le remboursement de l'argent lui-même se fait en dehors du site (Mobile Money, SasPay) : ici, nous en gardons la trace.",
                      confirmLabel: "Marquer comme remboursée",
                      reasonLabel: "Motif du remboursement",
                      reasonRequired: true,
                      notifyLabel: "Prévenir le client par email",
                    }}
                  />
                </>
              ) : null}

              {order.status === "ECHOUE" ? (
                <>
                  <AdminAction
                    action={validateOrderManuallyAction}
                    hidden={{ orderId: order.id }}
                    label="Valider le paiement"
                    variant="primary"
                    confirm={{
                      title: "Valider le paiement à la main",
                      description:
                        "À utiliser si le client a pourtant payé (Mobile Money direct, espèces, WhatsApp). Le client reçoit son accès et un email de confirmation.",
                      confirmLabel: "Valider le paiement",
                    }}
                  />
                  <p className="text-ink-soft basis-full text-sm">
                    Le paiement en ligne a échoué. Relancez le client sur
                    WhatsApp ci-dessous, ou validez-le ici s&apos;il a payé
                    autrement.
                  </p>
                </>
              ) : null}

              {order.status === "ANNULE" || order.status === "REMBOURSE" ? (
                <p className="text-ink-soft text-sm">
                  Cette commande est clôturée : aucune action n&apos;est
                  possible. Pour la refaire, créez une nouvelle commande.
                </p>
              ) : null}
            </div>
          </Panel>

          {reminderMessage ? (
            <Panel title="Relancer le client sur WhatsApp">
              <p className="text-ink-soft mb-3 text-sm">
                Message complet, déjà rédigé : il s&apos;ouvre dans WhatsApp, il
                ne reste qu&apos;à l&apos;envoyer.
                {order.product
                  ? " Il contient le lien de la fiche du produit : WhatsApp en affiche l'aperçu (affiche et titre) au-dessus du texte."
                  : ""}
              </p>
              <pre className="border-line bg-paper-raised text-ink rounded-lg border p-3 font-sans text-[0.8125rem] leading-relaxed break-words whitespace-pre-wrap">
                {reminderMessage}
              </pre>
              <div className="mt-4">
                {order.profile.phone ? (
                  <a
                    href={whatsappLinkTo(
                      order.profile.phone,
                      reminderMessage,
                      order.profile.country,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-success-text inline-flex min-h-11 items-center rounded-md px-4 text-sm font-medium text-white hover:brightness-110"
                  >
                    Relancer sur WhatsApp
                  </a>
                ) : (
                  <p className="text-ink-soft text-sm">
                    Ce client n&apos;a pas de numéro WhatsApp enregistré.
                  </p>
                )}
              </div>
            </Panel>
          ) : null}

          {physical ? (
            <Panel
              title="Livraison"
              actions={
                order.deliveryStatus ? (
                  <StatusBadge
                    label={DELIVERY[order.deliveryStatus].label}
                    variant={DELIVERY[order.deliveryStatus].variant}
                  />
                ) : undefined
              }
            >
              <Facts
                items={[
                  ...(recipient
                    ? [
                        { label: "Destinataire", value: recipient.name },
                        {
                          label: "Commandé par",
                          value: order.profile.phone
                            ? `${order.profile.name}, ${displayPhone(order.profile.phone)}`
                            : order.profile.name,
                        },
                      ]
                    : []),
                  { label: "Ville", value: order.shippingCity ?? "—" },
                  {
                    label: "Téléphone de livraison",
                    value: shippingPhone ?? "—",
                  },
                  {
                    label: "Adresse et repère",
                    value: (
                      <span className="whitespace-pre-wrap">
                        {order.shippingAddress ?? "—"}
                      </span>
                    ),
                  },
                  ...(wantedMode
                    ? [{ label: "Livraison et paiement", value: wantedMode }]
                    : []),
                  ...(wantedDay
                    ? [{ label: "Livraison souhaitée", value: wantedDay }]
                    : []),
                  {
                    label: "Remise",
                    value: order.deliveredAt
                      ? `Remise le ${formatDateTime(order.deliveredAt)}`
                      : "Pas encore remise",
                  },
                ]}
              />
              {order.status === "PAYE" ? (
                <div className="mt-5 flex flex-wrap items-start gap-3">
                  {shippingPhone ? (
                    <a
                      href={whatsappLinkTo(
                        shippingPhone,
                        recipient
                          ? `Bonjour ${recipient.name}, ${order.profile.name} a commandé pour vous une clé USB de formations. Où et quand pouvons-nous vous la remettre ?`
                          : `Bonjour ${order.profile.name}, nous préparons la livraison de votre clé USB. Où et quand pouvons-nous vous la remettre ?`,
                        order.profile.country,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="border-line text-success-text hover:border-success inline-flex min-h-9 items-center rounded-md border px-3 text-[0.8125rem] font-medium"
                    >
                      {recipient
                        ? "Écrire au destinataire sur WhatsApp"
                        : "Écrire au client sur WhatsApp"}
                    </a>
                  ) : null}
                  {order.deliveryStatus !== "EN_LIVRAISON" &&
                  order.deliveryStatus !== "LIVREE" ? (
                    <AdminAction
                      action={setDeliveryStatusAction}
                      hidden={{ orderId: order.id, status: "EN_LIVRAISON" }}
                      label="Marquer en livraison"
                      confirm={{
                        title: "Clé en cours de livraison",
                        description: "Le statut passe à « En livraison ».",
                        notifyLabel: "Prévenir le client par email",
                      }}
                    />
                  ) : null}
                  {order.deliveryStatus !== "LIVREE" ? (
                    <AdminAction
                      action={setDeliveryStatusAction}
                      hidden={{ orderId: order.id, status: "LIVREE" }}
                      label="Marquer comme livrée"
                      variant="primary"
                      confirm={{
                        title: "Clé remise au client",
                        description: "Le statut passe à « Livrée ».",
                        notifyLabel: "Prévenir le client par email",
                      }}
                    />
                  ) : (
                    <AdminAction
                      action={setDeliveryStatusAction}
                      hidden={{ orderId: order.id, status: "A_PREPARER" }}
                      label="Remettre à préparer"
                      variant="ghost"
                    />
                  )}
                </div>
              ) : null}
            </Panel>
          ) : null}

          {order.status === "PAYE" ? (
            <Panel
              title="Reçu de paiement"
              subtitle={
                order.receiptNumber
                  ? `Reçu n° ${order.receiptNumber}`
                  : "Le numéro est attribué à la première émission."
              }
            >
              <div className="flex flex-wrap items-start gap-3">
                <a
                  href={`/api/recu/${order.id}?download=1`}
                  className={actionButtonClass({ variant: "primary" })}
                >
                  Télécharger le reçu (PDF)
                </a>
                <AdminAction
                  action={sendReceiptEmailAction}
                  hidden={{ orderId: order.id }}
                  label="Envoyer le reçu par e-mail"
                  variant="outline"
                />
              </div>
            </Panel>
          ) : null}

          <Panel title="Paiements enregistrés">
            <ResponsiveTable
              rows={order.payments}
              rowKey={(payment) => payment.id}
              empty="Aucun paiement enregistré pour cette commande."
              columns={[
                {
                  header: "Date",
                  cell: (payment) => formatDateTime(payment.createdAt),
                },
                {
                  header: "Fournisseur",
                  cell: (payment) =>
                    payment.provider === "SASPAY"
                      ? "SasPay"
                      : "Validation manuelle",
                },
                {
                  header: "Référence",
                  hideOnMobile: true,
                  cell: (payment) => (
                    <code className="text-xs break-all">
                      {payment.providerRef}
                    </code>
                  ),
                },
                { header: "Statut", cell: (payment) => payment.status },
                {
                  header: "Montant",
                  right: true,
                  cell: (payment) => formatPrice(payment.amount),
                },
              ]}
            />
          </Panel>

          <Panel title="Historique">
            {order.events.length === 0 ? (
              <p className="text-ink-soft text-sm">
                Aucun événement enregistré.
              </p>
            ) : (
              <ol className="border-line relative ml-2 border-l">
                {order.events.map((event) => (
                  <li key={event.id} className="mb-4 ml-4 last:mb-0">
                    <span className="bg-brand absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full" />
                    <p className="text-ink text-sm">{event.message}</p>
                    <p className="text-ink-faint text-xs">
                      {formatDateTime(event.createdAt)}
                      {event.actorLabel ? ` · ${event.actorLabel}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="flex flex-col gap-6">
          <Panel title="Commande">
            <Facts
              items={[
                {
                  label: "Produit",
                  value: order.product?.name ?? order.service?.name ?? "—",
                },
                { label: "Quantité", value: order.quantity },
                {
                  label: "Prix unitaire",
                  value: formatPrice(order.unitPrice ?? order.amount),
                },
                {
                  label: "Total",
                  value: (
                    <strong className="tabular">
                      {formatPrice(order.amount)}
                    </strong>
                  ),
                },
                {
                  label: "Canal",
                  value:
                    order.channel === "BOUTIQUE"
                      ? "Paiement en ligne (SasPay)"
                      : "WhatsApp",
                },
                {
                  label: "Mode de remise",
                  value:
                    catalogProduct?.delivery === "cle-physique"
                      ? "Clé USB livrée"
                      : catalogProduct?.delivery === "manuel"
                        ? "Remise par WhatsApp"
                        : "Accès numérique",
                },
                {
                  label: "Référence",
                  value: <code className="text-xs break-all">{order.id}</code>,
                },
              ]}
            />
          </Panel>

          <Panel title="Client">
            <Facts
              items={[
                {
                  label: "Nom",
                  value: (
                    <Link
                      href={`/admin/clients/${order.profile.id}`}
                      className="text-brand-text font-medium underline-offset-4 hover:underline"
                    >
                      {order.profile.name}
                    </Link>
                  ),
                },
                { label: "Email", value: order.profile.email ?? "—" },
                {
                  label: "Téléphone",
                  value: displayPhone(order.profile.phone) || "—",
                },
                { label: "Pays", value: order.profile.country ?? "—" },
              ]}
            />
            {order.profile.phone ? (
              <a
                href={whatsappLinkTo(
                  order.profile.phone,
                  `Bonjour ${order.profile.name}, `,
                  order.profile.country,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="text-success-text mt-4 inline-block text-sm font-medium underline-offset-4 hover:underline"
              >
                Écrire sur WhatsApp
              </a>
            ) : null}
          </Panel>

          {order.profile.role !== "ADMIN" ? (
            <Panel title="Corriger l'email du client">
              <EmailForm
                action={correctClientEmailAction}
                hidden={{ orderId: order.id }}
                label="Nouvelle adresse email"
                help="À utiliser quand le client s'est trompé en saisissant son adresse (lien d'accès jamais reçu). L'ancien lien est invalidé et le nouveau part vers la bonne adresse."
                buttonLabel="Corriger et renvoyer le lien"
              />
            </Panel>
          ) : null}

          <Panel title="Note interne">
            <NoteForm
              action={saveOrderNoteAction}
              hidden={{ orderId: order.id }}
              label="Visible uniquement par l'équipe"
              defaultValue={order.internalNote}
              placeholder="Ex. : client rappelé, remise prévue samedi…"
            />
          </Panel>

          {manualPrefill ? (
            <Panel title="Secours">
              <ManualEmailForm
                action={sendManualFallbackEmailAction}
                orderId={order.id}
                defaultTo={manualPrefill.to}
                defaultSubject={manualPrefill.subject}
                defaultText={manualPrefill.text}
                configured={isManualEmailConfigured()}
              />
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
