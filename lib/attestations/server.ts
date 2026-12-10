import "server-only";
import { Prisma, type Attestation } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma/client";
import { generateAttestationCode, isAttestationCode } from "./code";
import { fromIsoDay, toIsoDay } from "./dates";
import type { AttestationInput, AttestationView } from "./model";

/** Client Prisma ordinaire ou transaction (les scripts de test s'exécutent dans une transaction annulée). */
type Db = Pick<typeof prisma, "attestation">;

/** Seules les colonnes que le public peut voir : jamais l'e-mail, ni l'auteur, ni le motif. */
const VIEW_SELECT = {
  code: true,
  fullName: true,
  formation: true,
  duration: true,
  topics: true,
  startDate: true,
  endDate: true,
  issuedOn: true,
  status: true,
} satisfies Prisma.AttestationSelect;

type ViewRow = Pick<Attestation, keyof typeof VIEW_SELECT>;

export function toAttestationView(row: ViewRow): AttestationView {
  return {
    code: row.code,
    fullName: row.fullName,
    formation: row.formation,
    duration: row.duration,
    topics: row.topics ?? [],
    startDate: toIsoDay(row.startDate),
    endDate: toIsoDay(row.endDate),
    issuedOn: toIsoDay(row.issuedOn),
    status: row.status,
  };
}

/**
 * Délivre une attestation. Le code est tiré au hasard ; en cas de collision (quasi
 * impossible : 31⁶ combinaisons par année) on retire un autre code.
 */
export async function createAttestation(
  input: AttestationInput,
  createdBy: string | null,
  db: Db = prisma,
): Promise<{ id: string; code: string }> {
  const year = Number(input.issuedOn.slice(0, 4));
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateAttestationCode(year);
    const taken = await db.attestation.findUnique({
      where: { code },
      select: { id: true },
    });
    if (taken) continue;
    try {
      const created = await db.attestation.create({
        data: {
          code,
          profileId: input.profileId,
          productId: input.productId,
          fullName: input.fullName,
          email: input.email,
          formation: input.formation,
          duration: input.duration,
          topics: input.topics,
          startDate: fromIsoDay(input.startDate),
          endDate: fromIsoDay(input.endDate),
          issuedOn: fromIsoDay(input.issuedOn),
          createdBy,
        },
        select: { id: true, code: true },
      });
      return created;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        continue;
      }
      throw error;
    }
  }
  throw new Error("Impossible de générer un code d'attestation unique.");
}

/**
 * Corrige une attestation (faute dans un nom, une date…). Le code ne change JAMAIS : le lien et le QR
 * code déjà remis restent valables et montrent la version corrigée.
 */
export async function updateAttestation(
  id: string,
  input: AttestationInput,
  db: Db = prisma,
) {
  return db.attestation.update({
    where: { id },
    data: {
      profileId: input.profileId,
      productId: input.productId,
      fullName: input.fullName,
      email: input.email,
      formation: input.formation,
      duration: input.duration,
      topics: input.topics,
      startDate: fromIsoDay(input.startDate),
      endDate: fromIsoDay(input.endDate),
      issuedOn: fromIsoDay(input.issuedOn),
    },
  });
}

/** Page publique et PDF : lecture par code, sans donnée de contact. */
export async function getPublicAttestation(
  code: string,
  db: Db = prisma,
): Promise<AttestationView | null> {
  if (!isAttestationCode(code)) return null;
  const row = await db.attestation.findUnique({
    where: { code },
    select: VIEW_SELECT,
  });
  return row ? toAttestationView(row) : null;
}

export async function getAttestationById(id: string, db: Db = prisma) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return db.attestation.findUnique({ where: { id } });
}

export type AttestationListFilters = {
  q?: string;
  status?: "VALIDE" | "REVOQUE";
};

export async function listAttestations(
  filters: AttestationListFilters,
  page: number,
  size: number,
) {
  const q = filters.q?.trim();
  const where: Prisma.AttestationWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { formation: { contains: q, mode: "insensitive" } },
            { code: { contains: q.toUpperCase() } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.attestation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * size,
      take: size,
    }),
    prisma.attestation.count({ where }),
  ]);
  return { rows, total };
}

export async function setAttestationStatus(
  id: string,
  status: "VALIDE" | "REVOQUE",
  reason: string | null,
  db: Db = prisma,
) {
  return db.attestation.update({
    where: { id },
    data:
      status === "REVOQUE"
        ? { status, revokedAt: new Date(), revokeReason: reason }
        : { status, revokedAt: null, revokeReason: null },
  });
}

export async function markAttestationSent(id: string, db: Db = prisma) {
  await db.attestation.update({ where: { id }, data: { sentAt: new Date() } });
}

/**
 * Attestations valides d'un client : rattachées à son profil, ou délivrées à la même
 * adresse e-mail (attestation saisie à la main, sans passer par son compte).
 */
export async function listClientAttestations(
  profile: { id: string; email: string | null },
  db: Db = prisma,
) {
  return db.attestation.findMany({
    where: {
      status: "VALIDE",
      OR: [
        { profileId: profile.id },
        ...(profile.email
          ? [{ email: { equals: profile.email, mode: "insensitive" as const } }]
          : []),
      ],
    },
    orderBy: { issuedOn: "desc" },
    select: { ...VIEW_SELECT, id: true },
  });
}

export type BatchBuyer = {
  profileId: string;
  name: string;
  email: string | null;
  paidAt: Date | null;
  /** Une attestation valide existe déjà pour cette formation. */
  alreadyIssued: boolean;
};

/** Acheteurs payés d'une formation, avec l'indication « attestation déjà délivrée ». */
export async function listBatchBuyers(
  productId: string,
): Promise<BatchBuyer[]> {
  const [orders, existing] = await Promise.all([
    prisma.order.findMany({
      where: { productId, status: "PAYE" },
      orderBy: { paidAt: "asc" },
      select: {
        paidAt: true,
        profile: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.attestation.findMany({
      where: { productId, status: "VALIDE", profileId: { not: null } },
      select: { profileId: true },
    }),
  ]);
  const issued = new Set(existing.map((row) => row.profileId));
  const seen = new Set<string>();
  const buyers: BatchBuyer[] = [];
  for (const order of orders) {
    if (seen.has(order.profile.id)) continue;
    seen.add(order.profile.id);
    buyers.push({
      profileId: order.profile.id,
      name: order.profile.name,
      email: order.profile.email,
      paidAt: order.paidAt,
      alreadyIssued: issued.has(order.profile.id),
    });
  }
  return buyers;
}
