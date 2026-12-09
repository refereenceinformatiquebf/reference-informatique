import "server-only";
import { prisma } from "@/lib/prisma/client";
import { getLegalSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import {
  buildReceiptData,
  receiptEligibility,
  type ReceiptData,
  type ReceiptLegalInput,
  type ReceiptRefusal,
} from "./model";

/** Client Prisma ordinaire ou transaction (les scripts de test s'exécutent dans une transaction annulée). */
type Db = Pick<typeof prisma, "order" | "$queryRaw">;

/**
 * Numéro du reçu d'une commande payée, attribué à la PREMIÈRE émission puis stable.
 * La séquence Postgres rend l'attribution atomique : deux demandes simultanées
 * obtiennent le même numéro (l'une écrit, l'autre relit) et jamais deux numéros.
 */
export async function ensureReceiptNumber(
  orderId: string,
  db: Db = prisma,
): Promise<string | null> {
  const written = await db.$queryRaw<{ receipt_number: string }[]>`
    UPDATE orders
    SET receipt_number = 'REC-'
      || to_char(COALESCE(paid_at, now()) AT TIME ZONE 'UTC', 'YYYY')
      || '-' || lpad(nextval('receipt_number_seq')::text, 6, '0')
    WHERE id = ${orderId}::uuid AND receipt_number IS NULL AND status = 'PAYE'
    RETURNING receipt_number`;
  if (written[0]) return written[0].receipt_number;

  const current = await db.order.findUnique({
    where: { id: orderId },
    select: { receiptNumber: true },
  });
  return current?.receiptNumber ?? null;
}

export type ReceiptResult =
  | { ok: true; data: ReceiptData; productName: string }
  | { ok: false; reason: "not_found" | ReceiptRefusal };

const emptyLegal: ReceiptLegalInput = {
  companyName: "",
  legalForm: "",
  address: "",
  contactEmail: "",
  registration: "",
  taxId: "",
};

/** Charge la commande et construit son reçu (numéro attribué si besoin). */
export async function loadReceipt(
  orderId: string,
  options: { db?: Db; legal?: ReceiptLegalInput } = {},
): Promise<ReceiptResult> {
  const db = options.db ?? prisma;
  if (!/^[0-9a-f-]{36}$/i.test(orderId))
    return { ok: false, reason: "not_found" };
  const order = await db.order.findUnique({
    where: { id: orderId },
    include: {
      product: { select: { name: true } },
      service: { select: { name: true } },
      profile: { select: { name: true, email: true, phone: true } },
      payments: { select: { provider: true, providerRef: true } },
    },
  });
  if (!order) return { ok: false, reason: "not_found" };

  const eligibility = receiptEligibility(order.status);
  if (!eligibility.ok) return { ok: false, reason: eligibility.reason };

  const number = await ensureReceiptNumber(order.id, db);
  if (!number) return { ok: false, reason: "not_found" };

  const legal =
    options.legal ?? (await getLegalSettings().catch(() => emptyLegal));
  const data = buildReceiptData({
    number,
    order,
    legal,
    siteName: SITE.name,
    phone: SITE.phoneDisplay,
    website: "www.reference-informatique.com",
  });
  return {
    ok: true,
    data,
    productName: order.product?.name ?? order.service?.name ?? "Commande",
  };
}
