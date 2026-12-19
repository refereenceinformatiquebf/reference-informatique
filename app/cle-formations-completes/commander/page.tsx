import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Container } from "@/components/ui/section";
import { IconWhatsapp } from "@/components/icons";
import { Check } from "@/components/key/check";
import { keyTypeClass } from "@/components/key/fonts";
import { KeyOrderForm } from "@/components/key/key-order-form";
import { KeyReviews } from "@/components/key/reviews";
import { getProduct } from "@/lib/catalog/live";
import { formatPrice } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { fr } from "@/lib/typography";
import { dayOf } from "@/lib/availability/rules";
import { MAX_KEY_QUANTITY } from "@/lib/validations/order";
import { FORM, HERO, ORDER_PAGE } from "@/lib/key-order/copy";
import {
  BF_CITIES,
  KEY_PATH,
  KEY_SLUG,
  deliveryBounds,
} from "@/lib/key-order/rules";

export const metadata: Metadata = {
  title: "Commander la Clé de Formations Complètes",
  // Page de formulaire : c'est la page de présentation qui doit être trouvée.
  robots: { index: false, follow: false },
};

// Les jours de livraison proposés dépendent de la date du jour : jamais de page figée.
export const dynamic = "force-dynamic";

/**
 * Le formulaire de commande, sur sa propre page : tous les boutons « Je commande » de la page de vente
 * l'ouvrent. Sans menu ni pied de page (lib/focus.ts) : on commande, ou on revient à la présentation.
 */
export default async function KeyOrderPage() {
  const product = await getProduct(KEY_SLUG);
  if (!product) notFound();

  const bounds = deliveryBounds(dayOf(new Date()));
  const price = formatPrice(product.price);
  const bullets = [
    ...HERO.bullets,
    "Une vraie personne vous répond sur WhatsApp",
  ];

  return (
    <div className={`bg-paper-raised ${keyTypeClass}`}>
      <Container className="max-w-5xl py-5 sm:py-10">
        <Link
          href={KEY_PATH}
          className="text-ink-soft hover:text-brand-text inline-flex min-h-11 items-center text-sm font-medium"
        >
          ← {ORDER_PAGE.back}
        </Link>

        <h1 className="text-ink mt-2 text-[1.625rem] leading-tight sm:text-[2.25rem]">
          {fr(FORM.title)}
        </h1>
        {/* Sur téléphone, le formulaire doit venir tout de suite : la règle par ville y est redite. */}
        <p className="text-ink-soft mt-2 hidden max-w-2xl leading-[1.65] sm:block">
          {fr(FORM.lead)}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-5 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
          <aside className="border-line bg-paper h-fit rounded-2xl border p-4 sm:p-6 lg:sticky lg:top-6">
            <div className="flex items-center gap-4">
              <Image
                src="/produits/cles/cle-formations-completes-usb.webp"
                alt=""
                width={220}
                height={720}
                priority
                className="h-24 w-auto shrink-0 lg:h-28"
              />
              <div className="min-w-0">
                <p className="text-ink leading-snug font-semibold">
                  {fr(product.name)}
                </p>
                <p className="text-ink-soft mt-1 text-sm">
                  {fr("Clé USB HP 64 Go · 11 formations")}
                </p>
                <p className="font-display text-ink tabular mt-2 text-[1.5rem] leading-none">
                  {price}
                </p>
                {product.compareAtPrice ? (
                  <p className="text-ink-faint tabular text-sm line-through">
                    {formatPrice(product.compareAtPrice)}
                  </p>
                ) : null}
              </div>
            </div>
            {/* Sur téléphone, le formulaire vient tout de suite : la liste reste pour les grands écrans. */}
            <ul className="border-line mt-5 hidden flex-col gap-2.5 border-t pt-5 text-sm lg:flex">
              {bullets.map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Check />
                  <span className="text-ink min-w-0">{fr(line)}</span>
                </li>
              ))}
            </ul>
          </aside>

          <div className="min-w-0">
            <div className="border-line bg-paper shadow-card rounded-2xl border p-5 sm:p-8">
              <KeyOrderForm
                unitPrice={product.price}
                maxQuantity={MAX_KEY_QUANTITY}
                bounds={bounds}
                cities={BF_CITIES}
                submitLabel={fr(FORM.submit)}
                legal={fr(FORM.legal)}
              />
            </div>
            <p className="text-ink-soft mt-5 flex flex-wrap items-center justify-center gap-x-2 text-center text-sm">
              {fr(ORDER_PAGE.question)}
              <a
                href={whatsappLink(ORDER_PAGE.questionMessage)}
                className="text-brand-text inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
              >
                <IconWhatsapp size={16} />
                {ORDER_PAGE.questionCta}
              </a>
            </p>
          </div>
        </div>
      </Container>

      {/* Sous le formulaire, ce que disent ceux qui ont déjà la clé. */}
      <KeyReviews className="border-line border-t" />
    </div>
  );
}
