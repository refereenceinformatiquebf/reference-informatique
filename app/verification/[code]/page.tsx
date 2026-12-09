import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { Container } from "@/components/ui/section";
import { buttonVariants } from "@/components/ui/button";
import {
  IconAlerte,
  IconCoche,
  IconCroix,
  IconTelecharger,
  IconWhatsapp,
} from "@/components/icons";
import { normalizeAttestationCode } from "@/lib/attestations/code";
import { formatCalendarDate, formatPeriod } from "@/lib/attestations/dates";
import { ATTESTATION_TEXTS } from "@/lib/attestations/model";
import { attestationVerificationUrl } from "@/lib/attestations/pdf";
import { getPublicAttestation } from "@/lib/attestations/server";
import { SITE, whatsappLink } from "@/lib/site";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const lookup = cache(async (raw: string) => {
  const code = normalizeAttestationCode(raw);
  return code ? await getPublicAttestation(code) : null;
});

export async function generateMetadata({
  params,
}: PageProps<"/verification/[code]">): Promise<Metadata> {
  const attestation = await lookup((await params).code);
  if (attestation?.status === "VALIDE") {
    return {
      title: `Attestation de ${attestation.fullName}`,
      description: `Attestation vérifiée : formation « ${attestation.formation} » délivrée par ${SITE.name}.`,
      robots: { index: false, follow: false },
    };
  }
  return {
    title: "Vérification d'une attestation",
    robots: { index: false, follow: false },
  };
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-12 pb-16 sm:pt-14">
      <Container className="max-w-xl">
        <div className="border-line bg-paper-raised rounded-2xl border p-5 shadow-[var(--shadow-card)] sm:p-7">
          {children}
        </div>
      </Container>
    </div>
  );
}

function StateIcon({
  tone,
  children,
}: {
  tone: "success" | "warning" | "danger";
  children: React.ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "mx-auto flex size-14 items-center justify-center rounded-[14px]",
        tone === "success" && "bg-success-bg text-success-text",
        tone === "warning" && "bg-warning-bg text-warning-text",
        tone === "danger" && "bg-danger-bg text-danger-text",
      )}
    >
      {children}
    </span>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-line flex justify-between gap-4 border-b py-3 last:border-b-0">
      <dt className="text-ink-soft shrink-0 text-sm">{label}</dt>
      <dd className="text-ink min-w-0 text-right text-sm font-medium break-words">
        {value}
      </dd>
    </div>
  );
}

export default async function VerificationPage({
  params,
}: PageProps<"/verification/[code]">) {
  const attestation = await lookup((await params).code);

  if (!attestation) {
    return (
      <Card>
        <div className="text-center">
          <StateIcon tone="danger">
            <IconCroix size={28} />
          </StateIcon>
          <h1 className="text-ink mt-4 text-[1.5rem] leading-tight">
            {fr("Code introuvable")}
          </h1>
          <p className="text-ink-soft mt-2 text-[0.9375rem] leading-relaxed">
            {fr(
              "Aucune attestation ne correspond à ce code. Vérifiez-le (il commence par « RI », par exemple RI-2026-K7M3QX) ou scannez de nouveau le QR code du document.",
            )}
          </p>
          <Link
            href="/verification"
            className={cn(buttonVariants({ variant: "outline" }), "mt-5")}
          >
            Saisir un autre code
          </Link>
        </div>
      </Card>
    );
  }

  if (attestation.status === "REVOQUE") {
    return (
      <Card>
        <div className="text-center">
          <StateIcon tone="warning">
            <IconAlerte size={28} />
          </StateIcon>
          <h1 className="text-ink mt-4 text-[1.5rem] leading-tight">
            {fr("Attestation non valide")}
          </h1>
          <p className="text-ink-soft mt-2 text-[0.9375rem] leading-relaxed">
            {fr(
              `Le document ${attestation.code} a été retiré par ${SITE.name} et n'est plus valable.`,
            )}
          </p>
          <a
            href={whatsappLink(
              `Bonjour, je souhaite des informations sur l'attestation ${attestation.code}.`,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "whatsapp" }), "mt-5")}
          >
            <IconWhatsapp size={18} />
            Contacter le support
          </a>
        </div>
      </Card>
    );
  }

  const share = `Attestation « ${attestation.formation} » délivrée par ${SITE.name}, vérifiable ici : ${attestationVerificationUrl(attestation.code)}`;
  return (
    <Card>
      <div className="text-center">
        <StateIcon tone="success">
          <IconCoche size={28} />
        </StateIcon>
        <h1 className="text-ink mt-4 text-[1.5rem] leading-tight">
          {fr("Attestation authentique")}
        </h1>
        <p className="text-ink-soft mt-2 text-[0.9375rem]">
          {fr(`Ce document a bien été délivré par ${SITE.name}.`)}
        </p>
      </div>

      <div className="border-line bg-paper mt-6 rounded-xl border p-5 text-center">
        <p className="text-ink-soft text-xs">{ATTESTATION_TEXTS.intro}</p>
        <p className="text-ink font-display mt-1 text-[1.75rem] leading-tight break-words sm:text-[2rem]">
          {attestation.fullName}
        </p>
        <p className="text-ink-soft mt-4 text-sm">{ATTESTATION_TEXTS.verb}</p>
        <p className="text-ink mt-1 text-lg font-medium break-words">
          «&nbsp;{attestation.formation}&nbsp;»
        </p>
      </div>

      <dl className="mt-4">
        <Row
          label="Période"
          value={formatPeriod(attestation.startDate, attestation.endDate)}
        />
        {attestation.duration ? (
          <Row label="Durée" value={attestation.duration} />
        ) : null}
        <Row label="Code de vérification" value={attestation.code} />
        <Row
          label="Délivrée le"
          value={formatCalendarDate(attestation.issuedOn)}
        />
      </dl>

      {attestation.topics.length > 0 ? (
        <div className="mt-5">
          <h2 className="text-ink mb-2.5 text-base">Points abordés</h2>
          <ul className="flex flex-col gap-2">
            {attestation.topics.map((topic) => (
              <li
                key={topic}
                className="text-ink flex items-start gap-2 text-sm"
              >
                <IconCoche
                  size={16}
                  className="text-success-text mt-0.5 shrink-0"
                />
                <span>{topic}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-6 flex flex-col gap-3">
        <a
          href={`/api/attestations/${attestation.code}/pdf?download=1`}
          className={buttonVariants({ size: "lg" })}
        >
          <IconTelecharger size={18} />
          Télécharger l&apos;attestation (PDF)
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(share)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          <IconWhatsapp size={18} />
          Partager sur WhatsApp
        </a>
      </div>

      <p className="text-ink-faint mt-6 text-center text-[0.6875rem] leading-relaxed">
        {fr(ATTESTATION_TEXTS.legal)}
      </p>
    </Card>
  );
}
