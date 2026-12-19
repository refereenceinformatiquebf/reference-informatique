import Image from "next/image";
import Link from "next/link";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FaqList } from "@/components/ui/faq-list";
import { Container, Eyebrow, IconChip } from "@/components/ui/section";
import { JsonLd } from "@/components/json-ld";
import { KeyOrderForm } from "@/components/key/key-order-form";
import { ModuleTile } from "@/components/key/module-tile";
import { StepsGrid } from "@/components/shop/steps-grid";
import { StickyBuyBar } from "@/components/shop/sticky-buy-bar";
import { MetaEvent } from "@/components/marketing/meta-event";
import { Icon } from "@/components/icons/icon-by-key";
import { IconCoche, IconFleche, IconWhatsapp } from "@/components/icons";
import { discountPercent, isProductAvailable } from "@/lib/catalog";
import { getProduct } from "@/lib/catalog/live";
import { getVisitorCountry, isHomeCountry } from "@/lib/geo";
import { dialCountryFor } from "@/lib/phone";
import { formatPrice } from "@/lib/format";
import { productParams } from "@/lib/meta-pixel";
import { SITE, whatsappLink } from "@/lib/site";
import { fr } from "@/lib/typography";
import { dayOf } from "@/lib/availability/rules";
import { MAX_KEY_QUANTITY } from "@/lib/validations/order";
import {
  BOX,
  DIASPORA,
  EXCEL,
  FINAL,
  FORM,
  HERO,
  KNOW,
  MODULES,
  MODULE_OUTCOMES,
  PAGE_FAQ,
  PROBLEMS,
  SECOND_WHATSAPP,
  SOLUTION,
  STATS,
  STEPS,
  WHY,
} from "@/lib/key-order/copy";
import {
  BF_CITIES,
  KEY_PATH,
  KEY_SLUG,
  deliveryBounds,
  mergeFaq,
} from "@/lib/key-order/rules";

// Typographie des pages de vente (règles .pack-type dans app/globals.css) : titres en
// Plus Jakarta Sans, texte en Inter, chargées sur cette page seulement.
const headingFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-pack-heading",
  display: "swap",
});
const bodyFont = Inter({
  subsets: ["latin"],
  variable: "--font-pack-body",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const product = await getProduct(KEY_SLUG);
  if (!product) {
    return {
      title: "Page introuvable",
      robots: { index: false, follow: false },
    };
  }
  const abroad = !isProductAvailable(product, await getVisitorCountry());
  return {
    title: product.seo.title,
    description: product.seo.description,
    alternates: { canonical: KEY_PATH },
    // Livrée au Burkina Faso : un visiteur étranger la voit et peut commander pour un proche par ce
    // lien, mais les moteurs de recherche ne l'indexent pas hors du Burkina.
    robots: abroad ? { index: false, follow: false } : undefined,
    openGraph: {
      title: product.seo.title,
      description: product.seo.description,
      images: product.poster
        ? [{ url: product.poster.src, alt: product.poster.alt }]
        : [
            {
              url: "/opengraph-image.png",
              width: 1200,
              height: 630,
              alt: SITE.name,
            },
          ],
    },
    twitter: { card: "summary_large_image" },
  };
}

const H2 = "text-ink text-[1.625rem] leading-tight sm:text-[2.125rem]";
const LEAD = "text-ink-soft text-[1.0625rem] leading-[1.7]";

function SectionTitle({
  eyebrow,
  title,
  lead,
  center,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  center?: boolean;
}) {
  return (
    <div
      className={
        center ? "mx-auto flex max-w-2xl flex-col items-center text-center" : ""
      }
    >
      {eyebrow ? <Eyebrow>{fr(eyebrow)}</Eyebrow> : null}
      <h2 className={`${H2} ${eyebrow ? "mt-2" : ""}`}>{fr(title)}</h2>
      {lead ? <p className={`${LEAD} mt-3`}>{fr(lead)}</p> : null}
    </div>
  );
}

function Check({ light }: { light?: boolean }) {
  return (
    <span
      aria-hidden
      className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full ${
        light ? "bg-white/15 text-white" : "bg-success-bg text-success-text"
      }`}
    >
      <IconCoche size={13} />
    </span>
  );
}

export default async function KeyLandingPage() {
  const product = await getProduct(KEY_SLUG);
  if (!product) notFound();

  // La page et son formulaire sont ouverts à tous : un proche à l'étranger paie, on livre au Burkina.
  const country = await getVisitorCountry();
  const abroad = country !== null && !isHomeCountry(country);
  const bullets = abroad ? HERO.bulletsAbroad : HERO.bullets;
  const bounds = deliveryBounds(dayOf(new Date()));
  const percent = discountPercent(product);
  const saving = product.compareAtPrice
    ? product.compareAtPrice - product.price
    : 0;
  const price = formatPrice(product.price);
  const groups = product.contents ?? [];
  const faq = mergeFaq(product.faq, PAGE_FAQ).map((item) => ({
    question: fr(item.question),
    answer: fr(item.answer),
  }));
  const questionLink = whatsappLink(
    "Bonjour, j'ai une question sur la Clé de Formations Complètes.",
  );

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.seo.description,
    sku: product.slug,
    brand: { "@type": "Brand", name: SITE.name },
    ...(product.poster ? { image: `${SITE.url}${product.poster.src}` } : {}),
    offers: {
      "@type": "Offer",
      url: `${SITE.url}${KEY_PATH}`,
      priceCurrency: "XOF",
      price: product.price,
      availability: "https://schema.org/InStock",
      seller: { "@type": "Organization", name: SITE.name },
      eligibleRegion: { "@type": "Country", name: "BF" },
    },
  };

  return (
    <div
      className={`pack-type pb-24 lg:pb-0 ${headingFont.variable} ${bodyFont.variable}`}
    >
      <JsonLd data={productJsonLd} />
      <MetaEvent name="ViewContent" params={productParams(product)} />

      {/* ============================== Héros ============================== */}
      <section
        className="bg-brand-900 relative overflow-hidden text-white"
        style={{
          backgroundImage:
            "radial-gradient(52rem 28rem at 88% -8%, rgba(21,101,192,0.65), transparent 62%), radial-gradient(36rem 22rem at -8% 108%, rgba(129,173,252,0.2), transparent 60%)",
        }}
      >
        <Container className="py-8 sm:py-12 lg:py-14">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
            <div className="flex min-w-0 flex-col gap-6">
              <p className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white ring-1 ring-white/20">
                <Icon name="cle-usb" size={16} />
                {fr(HERO.eyebrow)}
              </p>

              {abroad ? (
                <p className="max-w-xl rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm leading-relaxed text-white">
                  <span className="font-semibold">{fr(DIASPORA.title)}</span>{" "}
                  {fr(DIASPORA.text)}
                </p>
              ) : null}

              <h1 className="text-[1.75rem] text-white sm:text-[2.25rem] lg:text-[2.75rem]">
                {fr(HERO.title)}
              </h1>
              <p className="text-[1.0625rem] leading-[1.7] text-white/80 sm:text-lg">
                {fr(HERO.lead)}
              </p>

              {/* Carte de prix */}
              <div className="shadow-lift max-w-xl rounded-xl bg-white p-5 text-left sm:p-6">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  {percent ? (
                    <Badge variant="navy">{`-${percent} %`}</Badge>
                  ) : null}
                  <span className="text-ink-soft text-sm font-medium">
                    Prix promo
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-display text-ink tabular text-[2.5rem] leading-none">
                    {price}
                  </span>
                  {product.compareAtPrice ? (
                    <span className="text-ink-faint tabular text-lg line-through">
                      <span className="sr-only">Prix habituel : </span>
                      {formatPrice(product.compareAtPrice)}
                    </span>
                  ) : null}
                </div>
                {saving > 0 ? (
                  <p className="text-success-text mt-1 text-sm font-semibold">
                    {fr(`Vous économisez ${formatPrice(saving)}`)}
                  </p>
                ) : null}

                <Button
                  asChild
                  size="lg"
                  className="font-display mt-5 min-h-14 w-full text-base"
                  id="hero-cta"
                >
                  <Link href="#commander">
                    {fr(HERO.cta)}
                    <IconFleche size={18} />
                  </Link>
                </Button>
                <ul className="text-ink-soft mt-4 flex flex-col gap-2 text-sm">
                  {bullets.map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <Check />
                      <span className="min-w-0">{fr(line)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Affiche de l'offre */}
            <div className="mx-auto w-full max-w-[22rem] min-w-0 lg:max-w-md">
              {product.poster ? (
                <div className="shadow-pop relative overflow-hidden rounded-xl bg-white p-2 sm:p-3">
                  <div className="relative aspect-[905/1280] w-full">
                    <Image
                      src={product.poster.src}
                      alt={product.poster.alt}
                      fill
                      priority
                      sizes="(min-width: 1024px) 440px, 352px"
                      className="rounded-lg object-contain"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </Container>
      </section>

      {/* ============================ Chiffres ============================ */}
      <section className="bg-paper border-line border-b">
        <Container className="py-6 sm:py-8">
          <dl className="grid grid-cols-2 gap-y-6 text-center sm:grid-cols-4">
            {STATS.map((stat) => (
              <div key={stat.label} className="px-2">
                <dt className="sr-only">{stat.label}</dt>
                <dd>
                  <span className="font-display text-brand-text tabular block text-[1.75rem] leading-none sm:text-[2.25rem]">
                    {fr(stat.value)}
                  </span>
                  <span className="text-ink-soft mt-1.5 block text-sm">
                    {fr(stat.label)}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      {/* ============================ Problèmes ============================ */}
      <section className="bg-paper-raised py-12 sm:py-16">
        <Container className="max-w-3xl">
          <SectionTitle title={PROBLEMS.title} />
          <ul className="mt-8 flex flex-col gap-4">
            {PROBLEMS.items.map((item, index) => (
              <li
                key={item.title}
                className="border-line bg-paper flex items-start gap-4 rounded-xl border p-4 sm:p-5"
              >
                <span
                  aria-hidden
                  className="font-display bg-brand-50 text-brand-text flex size-9 shrink-0 items-center justify-center rounded-full text-sm"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-ink text-[1.0625rem] leading-snug">
                    {fr(item.title)}
                  </h3>
                  <p className="text-ink-soft mt-1.5 leading-[1.7]">
                    {fr(item.text)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p className="border-brand bg-paper font-display text-ink mt-8 rounded-r-lg border-l-4 px-5 py-4 text-[1.1875rem] leading-snug">
            {fr(PROBLEMS.verdict)}
          </p>
        </Container>
      </section>

      {/* ============================ Solution ============================ */}
      <section className="bg-paper py-12 sm:py-16">
        <Container>
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
            <div className="flex flex-col gap-5">
              <SectionTitle eyebrow={SOLUTION.eyebrow} title={SOLUTION.title} />
              {SOLUTION.paragraphs.map((paragraph) => (
                <p key={paragraph} className={LEAD}>
                  {fr(paragraph)}
                </p>
              ))}
            </div>
            <div className="from-brand-50 to-paper-raised border-line relative mx-auto flex w-full max-w-sm items-center justify-center gap-6 overflow-hidden rounded-2xl border bg-gradient-to-br px-6 py-8 sm:max-w-md">
              <Image
                src="/produits/cles/cle-formations-completes-usb.webp"
                alt="La clé USB HP de 64 Go, USB 3.0, livrée avec les formations"
                width={220}
                height={720}
                className="h-64 w-auto drop-shadow-lg sm:h-72"
              />
              <ul className="flex min-w-0 flex-col gap-3">
                {["Vidéos HD", "Manuels PDF", "Sans internet"].map((label) => (
                  <li
                    key={label}
                    className="border-line bg-paper text-ink inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium shadow-sm"
                  >
                    <Check />
                    {fr(label)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Container>
      </section>

      {/* ============================ Contenu ============================ */}
      <section className="bg-paper-raised py-12 sm:py-16" id="contenu">
        <Container>
          <SectionTitle
            eyebrow={MODULES.eyebrow}
            title={MODULES.title}
            lead={MODULES.lead}
          />

          {/* Excel avancé : le module que les clients regardent en premier. */}
          <div className="bg-brand-900 mt-10 overflow-hidden rounded-2xl p-6 text-white sm:p-8">
            <div className="flex items-center gap-4">
              <ModuleTile name="Excel avancé" />
              <p className="text-sm font-semibold tracking-wide text-white/75 uppercase">
                {fr(EXCEL.eyebrow)}
              </p>
            </div>
            <h3 className="mt-4 text-[1.5rem] leading-tight text-white sm:text-[1.875rem]">
              {fr(EXCEL.title)}
            </h3>
            <p className="mt-2 max-w-2xl leading-[1.7] text-white/80">
              {fr(EXCEL.lead)}
            </p>
            <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {EXCEL.gains.map((gain) => (
                <li
                  key={gain.title}
                  className="flex items-start gap-3 rounded-xl bg-white/10 p-4 ring-1 ring-white/15"
                >
                  <Check light />
                  <div className="min-w-0">
                    <h4 className="text-[1.0625rem] leading-snug text-white">
                      {fr(gain.title)}
                    </h4>
                    <p className="mt-1 text-[0.9375rem] leading-[1.65] text-white/80">
                      {fr(gain.text)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <Button
              asChild
              variant="inverse"
              size="lg"
              className="font-display mt-6 min-h-14 w-full text-base sm:w-auto"
            >
              <Link href="#commander">
                {fr(HERO.cta)}
                <IconFleche size={18} />
              </Link>
            </Button>
          </div>

          <div className="mt-10 flex flex-col gap-10">
            {groups.map((group) => (
              <div key={group.title}>
                <h3 className="text-ink text-[1.25rem]">{fr(group.title)}</h3>
                <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {group.items.map((item) => (
                    <li
                      key={item.name}
                      className="border-line bg-paper flex items-start gap-4 rounded-xl border p-4 sm:p-5"
                    >
                      <ModuleTile name={item.name} />
                      <div className="min-w-0">
                        <h4 className="text-ink text-[1.0625rem] leading-snug">
                          {fr(item.name)}
                        </h4>
                        <p className="text-ink-soft mt-1.5 text-[0.9375rem] leading-[1.65]">
                          {fr(MODULE_OUTCOMES[item.name] ?? item.detail ?? "")}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* ============================ Pourquoi ============================ */}
      <section className="bg-paper py-12 sm:py-16">
        <Container>
          <SectionTitle eyebrow={WHY.eyebrow} title={WHY.title} />
          <ul className="mt-10 grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {WHY.items.map((item) => (
              <li key={item.title} className="flex flex-col gap-3">
                <IconChip name={item.icon} size={48} />
                <h3 className="text-ink text-[1.125rem] leading-snug">
                  {fr(item.title)}
                </h3>
                <p className="text-ink-soft leading-[1.7]">{fr(item.text)}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* ======================= Colis + témoignage ======================= */}
      <section className="bg-paper-raised py-12 sm:py-16">
        <Container>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-12">
            <div className="border-line bg-paper shadow-card rounded-2xl border p-6 sm:p-8">
              <Eyebrow>{fr(BOX.eyebrow)}</Eyebrow>
              <h2 className="text-ink mt-2 text-[1.5rem] leading-tight sm:text-[1.875rem]">
                {fr(BOX.title)}
              </h2>
              <ul className="mt-6 flex flex-col gap-3.5">
                {BOX.items.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <Check />
                    <span className="text-ink min-w-0 leading-[1.6]">
                      {fr(item)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-6">
              {product.testimonial ? (
                <figure className="border-line bg-paper rounded-2xl border p-6 sm:p-8">
                  <blockquote className="font-display text-ink text-[1.375rem] leading-snug">
                    «&nbsp;{fr(product.testimonial.quote)}&nbsp;»
                  </blockquote>
                  <figcaption className="text-ink-soft mt-4 text-sm">
                    {product.testimonial.author}
                    {product.testimonial.city
                      ? `, ${product.testimonial.city}`
                      : ""}
                  </figcaption>
                </figure>
              ) : null}
              <div className="border-line bg-paper rounded-2xl border p-6 sm:p-8">
                <h3 className="text-ink text-[1.125rem]">{fr(KNOW.title)}</h3>
                <ul className="mt-4 flex flex-col gap-3">
                  {KNOW.items.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span
                        aria-hidden
                        className="bg-brand mt-[0.6rem] size-[7px] shrink-0 rounded-full"
                      />
                      <span className="text-ink-soft min-w-0 leading-[1.65]">
                        {fr(item)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* ============================== Étapes ============================== */}
      <section className="bg-paper py-12 sm:py-16">
        <Container className="max-w-4xl">
          <SectionTitle eyebrow={STEPS.eyebrow} title={STEPS.title} />
          <div className="mt-10">
            <StepsGrid steps={[...STEPS.items]} />
          </div>
        </Container>
      </section>

      {/* =============================== FAQ =============================== */}
      <section className="bg-paper-raised py-12 sm:py-16">
        <Container className="max-w-3xl">
          <SectionTitle
            eyebrow="Questions fréquentes"
            title="Les questions qu'on nous pose le plus"
          />
          <div className="mt-8">
            <FaqList items={faq} />
          </div>
        </Container>
      </section>

      {/* ============================ Commande ============================ */}
      <section
        id="commander"
        className="bg-paper border-line scroll-mt-4 border-t py-12 sm:py-16"
      >
        <Container className="max-w-5xl">
          <SectionTitle
            eyebrow={FORM.eyebrow}
            title={FORM.title}
            lead={FORM.lead}
            center
          />
          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
            <aside className="border-line bg-paper-raised h-fit rounded-2xl border p-6 lg:sticky lg:top-6">
              <div className="flex items-center gap-4">
                <Image
                  src="/produits/cles/cle-formations-completes-usb.webp"
                  alt=""
                  width={220}
                  height={720}
                  className="h-28 w-auto shrink-0"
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
              <ul className="border-line mt-5 flex flex-col gap-2.5 border-t pt-5 text-sm">
                {[
                  ...bullets,
                  "Une vraie personne vous répond sur WhatsApp",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check />
                    <span className="text-ink min-w-0">{fr(line)}</span>
                  </li>
                ))}
              </ul>
            </aside>

            <div className="border-line bg-paper shadow-card rounded-2xl border p-5 sm:p-8">
              <KeyOrderForm
                unitPrice={product.price}
                maxQuantity={MAX_KEY_QUANTITY}
                bounds={bounds}
                cities={BF_CITIES}
                submitLabel={fr(FORM.submit)}
                legal={fr(FORM.legal)}
                abroad={abroad}
                dialCountry={dialCountryFor(country)}
              />
            </div>
          </div>
        </Container>
      </section>

      {/* ============================ Dernier appel ============================ */}
      <section className="bg-brand-900 py-12 text-white sm:py-16">
        <Container className="max-w-3xl text-center">
          <h2 className="text-[1.75rem] text-white sm:text-[2.25rem]">
            {fr(FINAL.title)}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-[1.0625rem] leading-[1.7] text-white/80">
            {fr(FINAL.text)}
          </p>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              asChild
              variant="inverse"
              size="lg"
              className="font-display min-h-14 w-full text-base sm:w-auto"
              id="final-cta"
            >
              <Link href="#commander">
                {fr(FINAL.cta)}
                <IconFleche size={18} />
              </Link>
            </Button>
            <Button
              asChild
              variant="whatsapp"
              size="lg"
              className="min-h-14 w-full text-base sm:w-auto"
            >
              <a href={questionLink}>
                <IconWhatsapp size={18} />
                Une question ? WhatsApp
              </a>
            </Button>
          </div>
          <p className="mt-6 text-sm text-white/70">
            {SITE.phoneDisplay} · {SECOND_WHATSAPP.display}
          </p>
          <p className="mt-6 text-xs text-white/55">
            {SITE.name} · Burkina Faso ·{" "}
            <Link
              href="/conditions-generales"
              className="underline underline-offset-4"
            >
              Conditions générales
            </Link>
            {" · "}
            <Link
              href="/politique-de-confidentialite"
              className="underline underline-offset-4"
            >
              Confidentialité
            </Link>
            {" · "}
            <Link
              href="/mentions-legales"
              className="underline underline-offset-4"
            >
              Mentions légales
            </Link>
          </p>
        </Container>
      </section>

      <div className="lg:hidden">
        <StickyBuyBar
          href="#commander"
          label="Commander"
          name={product.name}
          price={price}
          hideWhileVisible={["hero-cta", "commander", "final-cta"]}
        />
      </div>
    </div>
  );
}
