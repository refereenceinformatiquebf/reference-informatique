import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/section";
import { IconCoche, IconWhatsapp } from "@/components/icons";
import { formatPrice } from "@/lib/format";
import { THANKS } from "@/lib/key-order/copy";
import { fr } from "@/lib/typography";

/**
 * Ce que voit le client juste après avoir commandé sa clé : ce qui est enregistré, ce qui se passe
 * ensuite, et un bouton pour écrire tout de suite à l'équipe sur WhatsApp. Affichage seul.
 */
export function KeyThanks({
  firstName,
  reference,
  quantity,
  total,
  city,
  address,
  wish,
  whatsappHref,
  backHref,
  recipient,
}: {
  /** La personne qui reçoit la clé, si ce n'est pas le client. */
  recipient?: string;
  firstName: string;
  reference: string;
  quantity: number;
  total: number;
  city: string;
  address: string;
  wish: string;
  whatsappHref: string;
  backHref: string;
}) {
  return (
    <section className="bg-paper-raised py-10 sm:py-16">
      <Container className="max-w-2xl">
        <div className="border-line bg-paper shadow-card rounded-2xl border p-6 sm:p-9">
          <span
            aria-hidden
            className="bg-success-bg text-success-text flex size-14 items-center justify-center rounded-full"
          >
            <IconCoche size={30} />
          </span>
          <h1 className="text-ink mt-5 text-[1.75rem] leading-tight sm:text-[2.25rem]">
            {fr(THANKS.title(firstName))}
          </h1>
          <p className="text-ink-soft mt-3 text-[1.0625rem] leading-[1.7]">
            {fr(recipient ? THANKS.leadRelative(recipient) : THANKS.lead)}
          </p>

          <dl className="border-line bg-paper-raised mt-7 grid grid-cols-1 gap-x-6 gap-y-4 rounded-xl border p-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-faint">Référence</dt>
              <dd className="text-ink tabular font-semibold">{reference}</dd>
            </div>
            <div>
              <dt className="text-ink-faint">Commande</dt>
              <dd className="text-ink font-semibold">
                {quantity} clé{quantity > 1 ? "s" : ""} · {formatPrice(total)}
              </dd>
            </div>
            {recipient ? (
              <div className="sm:col-span-2">
                <dt className="text-ink-faint">Remise à</dt>
                <dd className="text-ink font-semibold">{recipient}</dd>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <dt className="text-ink-faint">Lieu de livraison (gratuite)</dt>
              <dd className="text-ink font-semibold">
                {fr(`${city}, ${address}`)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-ink-faint">Jour souhaité</dt>
              <dd className="text-ink font-semibold">{fr(wish)}</dd>
            </div>
          </dl>

          <Button
            asChild
            variant="whatsapp"
            size="lg"
            className="font-display mt-7 min-h-14 w-full text-base"
          >
            <a href={whatsappHref}>
              <IconWhatsapp size={20} />
              Écrire à l&apos;équipe sur WhatsApp
            </a>
          </Button>

          <h2 className="text-ink mt-9 text-[1.25rem]">
            Ce qui se passe maintenant
          </h2>
          <ol className="mt-4 flex flex-col gap-4">
            {(recipient ? THANKS.nextRelative(recipient) : THANKS.next).map(
              (text, index) => (
                <li key={text} className="flex items-start gap-4">
                  <span
                    aria-hidden
                    className="font-display bg-brand-50 text-brand-text flex size-8 shrink-0 items-center justify-center rounded-full text-sm"
                  >
                    {index + 1}
                  </span>
                  <p className="text-ink-soft min-w-0 pt-0.5 leading-[1.65]">
                    {fr(text)}
                  </p>
                </li>
              ),
            )}
          </ol>

          <p className="mt-8 text-center text-sm">
            <Link
              href={backHref}
              className="text-brand-text font-semibold underline underline-offset-4"
            >
              Revoir la page de la clé
            </Link>
          </p>
        </div>
      </Container>
    </section>
  );
}
