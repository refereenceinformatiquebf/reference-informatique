import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Container, SectionHeading } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IconCroix } from "@/components/icons";
import { extractAttestationCode } from "@/lib/attestations/code";
import { fr } from "@/lib/typography";

export const metadata: Metadata = {
  title: "Vérifier une attestation",
  description:
    "Vérifiez l'authenticité d'une attestation de participation délivrée par Référence Informatique.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Saisie du code imprimé sur l'attestation. Un formulaire GET ordinaire : il
 * fonctionne sans JavaScript, et le code se corrige tout seul (« N° ri 2026 … »).
 */
export default async function VerificationIndexPage({
  searchParams,
}: PageProps<"/verification">) {
  const params = await searchParams;
  const typed = typeof params.code === "string" ? params.code : "";
  const code = typed ? extractAttestationCode(typed) : null;
  if (code) redirect(`/verification/${code}`);

  return (
    <div className="pt-12 pb-16 sm:pt-14">
      <Container className="max-w-xl">
        <SectionHeading
          as="h1"
          eyebrow="Vérification"
          title={fr("Vérifier une attestation")}
          lead={fr(
            "Saisissez le code inscrit sur le document, ou scannez son QR code.",
          )}
        />
        <form
          action="/verification"
          method="get"
          className="border-line bg-paper-raised mt-8 flex flex-col gap-4 rounded-2xl border p-5 sm:p-6"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="code">Code de vérification</Label>
            <Input
              id="code"
              name="code"
              defaultValue={typed}
              placeholder="RI-2026-K7M3QX"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
              aria-describedby={typed ? "code-erreur" : undefined}
            />
          </div>
          {typed ? (
            <p
              id="code-erreur"
              role="alert"
              className="bg-danger-bg text-danger-text flex items-start gap-2 rounded-md px-3 py-2.5 text-sm"
            >
              <IconCroix size={16} className="mt-0.5 shrink-0" />
              Ce code n&apos;est pas reconnu. Il commence par « RI » suivi de
              l&apos;année, par exemple RI-2026-K7M3QX.
            </p>
          ) : null}
          <Button type="submit" size="lg">
            Vérifier
          </Button>
        </form>
      </Container>
    </div>
  );
}
