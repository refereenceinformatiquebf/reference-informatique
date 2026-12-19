import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { FaqList } from "@/components/ui/faq-list";
import {
  CheckList,
  Container,
  Eyebrow,
  IconChip,
  SectionHeading,
} from "@/components/ui/section";
import { JsonLd } from "@/components/json-ld";
import { HowItWorks } from "@/components/shop/how-it-works";
import { Price } from "@/components/shop/price";
import { ProductCard } from "@/components/shop/product-card";
import { ProductCover } from "@/components/shop/product-cover";
import { IconBouclier, IconWhatsapp } from "@/components/icons";
import { formatPrice } from "@/lib/format";
import {
  PRODUCT_KINDS,
  discountPercent,
  isOrderableByLink,
  isProductAvailable,
} from "@/lib/catalog";
import { getProduct, getRelatedProducts } from "@/lib/catalog/live";
import { ROOT_PATH_PRODUCT_SLUGS, productPath } from "@/lib/catalog/paths";
import { getVisitorCountry } from "@/lib/geo";
import { getTestimonialForProduct } from "@/lib/testimonials";
import { SITE, whatsappLink } from "@/lib/site";
import { fr } from "@/lib/typography";

export async function generateMetadata({
  params,
}: PageProps<"/boutique/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const country = await getVisitorCountry();
  const product = await getProduct(slug);
  if (!product) {
    return {
      title: "Page introuvable",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: product.seo.title,
    description: product.seo.description,
    alternates: { canonical: productPath(product.slug) },
    // Une offre réservée à un autre pays reste lisible par son lien, mais n'est pas indexée.
    ...(isProductAvailable(product, country)
      ? {}
      : { robots: { index: false, follow: false } }),
    openGraph: {
      title: product.seo.title,
      description: product.seo.description,
      // Sans affiche, l'image du site : un openGraph défini ici remplace sinon
      // celui du site et la fiche n'aurait aucune image de partage.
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

export default async function ProductPage({
  params,
}: PageProps<"/boutique/[slug]">) {
  const { slug } = await params;
  // Fiche à adresse courte : /boutique/<slug> n'en est plus que l'ancien chemin.
  if (ROOT_PATH_PRODUCT_SLUGS.has(slug)) permanentRedirect(productPath(slug));
  const country = await getVisitorCountry();
  // Un produit réservé à un autre pays n'est pas listé pour ce visiteur, mais sa fiche s'ouvre par
  // un lien direct (publicité, WhatsApp) ; une clé physique s'y commande aussi, pour un proche.
  const product = await getProduct(slug);
  if (!product) notFound();
  const canOrder = isOrderableByLink(product, country);
  const forRelative = canOrder && !isProductAvailable(product, country);

  const kind = PRODUCT_KINDS[product.kind];
  const percent = discountPercent(product);
  const related = await getRelatedProducts(product, country, 3);
  const testimonial = await getTestimonialForProduct(product.slug);
  const orderHref = `/commande/${product.slug}`;
  const isKey = product.kind === "cle";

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
      url: `${SITE.url}${productPath(product.slug)}`,
      priceCurrency: "XOF",
      price: product.price,
      availability: "https://schema.org/InStock",
      seller: { "@type": "Organization", name: SITE.name },
      ...(product.restrictedTo
        ? {
            eligibleRegion: product.restrictedTo.map((code) => ({
              "@type": "Country",
              name: code,
            })),
          }
        : {}),
    },
  };

  return (
    <div className="pb-24 lg:pb-0">
      <JsonLd data={productJsonLd} />

      {/* ======================= En-tête de fiche ======================= */}
      <section className="bg-paper border-line border-b">
        <Container className="py-8 sm:py-10">
          <Breadcrumb
            items={[
              { label: "Accueil", href: "/" },
              { label: "Boutique", href: "/boutique" },
              { label: kind.plural, href: `/boutique?famille=${product.kind}` },
              { label: product.name },
            ]}
          />

          <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
            {/* Visuel */}
            <div className="lg:sticky lg:top-24 lg:self-start">
              <div className="border-line bg-paper-raised relative overflow-hidden rounded-xl border">
                {product.poster ? (
                  <div className="relative aspect-[4/5] w-full">
                    <Image
                      src={product.poster.src}
                      alt={product.poster.alt}
                      fill
                      priority
                      sizes="(min-width: 1024px) 520px, 100vw"
                      className="object-contain"
                    />
                  </div>
                ) : (
                  <ProductCover product={product} />
                )}
              </div>
              {product.poster ? (
                <p className="text-ink-faint mt-3 text-xs">
                  Affiche de l&rsquo;offre. Les informations de cette page
                  (prix, contenu, livraison) font foi.
                </p>
              ) : null}
            </div>

            {/* Informations et achat */}
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral">{kind.label}</Badge>
                {product.badge ? (
                  <Badge variant="success">{fr(product.badge)}</Badge>
                ) : null}
                {isKey ? (
                  <Badge variant="outline">Disponible au Burkina Faso</Badge>
                ) : null}
              </div>

              <div>
                <h1 className="text-ink text-[2rem] leading-[1.1] tracking-[-0.02em] sm:text-[2.5rem]">
                  {product.name}
                </h1>
                <p className="text-ink-soft mt-4 text-[1.0625rem] leading-relaxed">
                  {product.tagline}
                </p>
              </div>

              <ul className="grid grid-cols-2 gap-3">
                {product.facts.map((fact) => (
                  <li
                    key={fact.label}
                    className="border-line bg-paper-raised flex items-center gap-3 rounded-lg border p-3"
                  >
                    <IconChip name={fact.icon} size={36} className="bg-paper" />
                    <span className="text-ink text-[0.8125rem] leading-snug font-medium">
                      {fact.label}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="border-line bg-paper shadow-card rounded-xl border p-5 sm:p-6">
                <Price
                  price={product.price}
                  compareAtPrice={product.compareAtPrice}
                  size="lg"
                  showDiscount
                />
                {percent && product.compareAtPrice ? (
                  <p className="text-success-text mt-2 text-sm font-medium">
                    {`Vous économisez ${formatPrice(product.compareAtPrice - product.price)}`}
                  </p>
                ) : null}

                {forRelative ? (
                  <div className="border-brand bg-brand-50 mt-5 rounded-lg border p-4">
                    <p className="font-display text-ink text-[1.125rem] leading-snug">
                      Vous êtes hors du Burkina Faso ?
                    </p>
                    <p className="text-ink-soft mt-1.5 text-sm leading-relaxed">
                      Commandez pour un proche : vous payez en ligne, nous lui
                      remettons la clé au Burkina Faso.
                    </p>
                  </div>
                ) : null}
                {canOrder ? null : (
                  <div className="border-line bg-paper-raised mt-5 rounded-lg border p-4">
                    <p className="font-display text-ink text-[1.125rem] leading-snug">
                      Cette offre est réservée au Burkina Faso
                    </p>
                    <p className="text-ink-soft mt-1.5 text-sm leading-relaxed">
                      Elle est livrée uniquement au Burkina Faso, et la commande
                      n&apos;est proposée qu&apos;aux visiteurs qui s&apos;y
                      trouvent. Une question ? Écrivez-nous sur WhatsApp.
                    </p>
                  </div>
                )}
                <div className="mt-5 flex flex-col gap-3">
                  {canOrder ? (
                    <Button asChild size="lg" className="w-full">
                      <Link href={orderHref}>Commander maintenant</Link>
                    </Button>
                  ) : null}
                  <Button asChild variant="outline" className="w-full">
                    <a
                      href={whatsappLink(
                        `Bonjour, j'ai une question sur « ${product.name} ».`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <IconWhatsapp size={18} />
                      Poser une question sur WhatsApp
                    </a>
                  </Button>
                </div>

                {canOrder ? (
                  <p className="text-ink-faint mt-4 flex items-start gap-2 text-xs leading-relaxed">
                    <IconBouclier size={16} className="mt-px shrink-0" />
                    Paiement sécurisé par carte bancaire ou Mobile Money. Nous
                    ne voyons jamais vos codes.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* ======================= Le récit ======================= */}
      <section className="py-14 sm:py-20">
        <Container className="grid grid-cols-1 gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-16">
          <div>
            <Eyebrow>
              {isKey ? "Pourquoi cette clé" : "Pourquoi ce produit"}
            </Eyebrow>
            <div className="mt-4 flex max-w-2xl flex-col gap-5">
              {product.story.map((paragraph, index) => (
                <p
                  key={index}
                  className={
                    index === 0
                      ? "font-display text-ink text-[1.5rem] leading-snug"
                      : "text-ink-soft text-[1.0625rem] leading-relaxed"
                  }
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </div>

          <div className="border-line bg-paper h-fit rounded-xl border p-6 sm:p-7">
            <h2 className="font-display text-ink text-[1.5rem] leading-tight">
              Ce que vous obtenez
            </h2>
            <CheckList items={product.highlights} className="mt-5" />
          </div>
        </Container>
      </section>

      {/* ======================= Contenu détaillé ======================= */}
      {product.contents && product.contents.length > 0 ? (
        <section className="bg-paper border-line border-y py-14 sm:py-20">
          <Container>
            <SectionHeading
              eyebrow="Le contenu"
              title={
                isKey ? "Ce que contient la clé" : "Ce que contient ce produit"
              }
            />
            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
              {product.contents.map((group) => (
                <div
                  key={group.title}
                  className="border-line bg-paper-raised rounded-lg border p-6"
                >
                  <h3 className="font-display text-ink text-[1.25rem] leading-tight">
                    {group.title}
                  </h3>
                  <ul className="mt-4 flex flex-col gap-4">
                    {group.items.map((item) => (
                      <li key={item.name} className="flex items-start gap-3">
                        <span
                          aria-hidden
                          className="bg-brand mt-[0.55rem] h-[7px] w-[7px] shrink-0 rounded-full"
                        />
                        <span>
                          <span className="text-ink block text-[0.9375rem] leading-snug font-medium">
                            {item.name}
                          </span>
                          {item.detail ? (
                            <span className="text-ink-soft mt-0.5 block text-sm leading-relaxed">
                              {item.detail}
                            </span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {/* ======================= Pour qui ======================= */}
      <section className="py-14 sm:py-20">
        <Container className="grid grid-cols-1 gap-10 md:grid-cols-2">
          <div>
            <SectionHeading
              as="h2"
              eyebrow="Pour qui ?"
              title="Ce produit est fait pour vous si…"
            />
            <CheckList items={product.forWho} className="mt-6" />
          </div>
          {product.notForWho && product.notForWho.length > 0 ? (
            <div className="border-line bg-paper h-fit rounded-xl border p-6 sm:p-7">
              <h2 className="font-display text-ink text-[1.375rem] leading-tight">
                Ce qu&rsquo;il est bon de savoir
              </h2>
              <ul className="mt-4 flex flex-col gap-3">
                {product.notForWho.map((note) => (
                  <li
                    key={note}
                    className="text-ink-soft text-[0.9375rem] leading-relaxed"
                  >
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Container>
      </section>

      {/* ======================= Livraison ======================= */}
      <section className="bg-paper border-line border-y py-14 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Après votre commande"
            title="Comment vous le recevez"
          />
          <div className="mt-10">
            <HowItWorks mode={product.delivery} />
          </div>
        </Container>
      </section>

      {/* ======================= Témoignage ======================= */}
      {testimonial ? (
        <section className="py-14 sm:py-20">
          <Container>
            <figure className="mx-auto max-w-3xl text-center">
              <blockquote className="font-display text-ink text-[1.5rem] leading-snug sm:text-[1.875rem]">
                «&nbsp;{fr(testimonial.quote)}&nbsp;»
              </blockquote>
              <figcaption className="text-ink-soft mt-5 text-sm">
                <span className="text-ink font-medium">
                  {testimonial.author}
                </span>
                {testimonial.city ? `, ${testimonial.city}` : ""}
                <span className="text-ink-faint">
                  {" "}
                  · message d&rsquo;un client
                </span>
              </figcaption>
            </figure>
          </Container>
        </section>
      ) : null}

      {/* ======================= FAQ ======================= */}
      <section className="bg-paper border-line border-y py-14 sm:py-20">
        <Container className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.6fr]">
          <SectionHeading
            eyebrow="Questions fréquentes"
            title="Avant de commander"
            lead="Une question qui n'est pas ici ? Écrivez-nous sur WhatsApp."
          />
          <FaqList items={product.faq} />
        </Container>
      </section>

      {/* ======================= Suggestions ======================= */}
      {related.length > 0 ? (
        <section className="pt-14 pb-10 sm:pt-16 sm:pb-12">
          <Container>
            <SectionHeading
              eyebrow="Pour aller plus loin"
              title="Vous aimerez aussi"
            />
            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item, index) => (
                <ProductCard key={item.slug} product={item} index={index} />
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {/* ======================= Barre d'achat mobile ======================= */}
      {canOrder ? (
        <div className="border-line bg-paper/95 fixed inset-x-0 bottom-0 z-40 border-t p-3 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-ink-soft truncate text-xs">{product.name}</p>
              <p className="font-display text-ink tabular text-[1.375rem] leading-tight">
                {formatPrice(product.price)}
              </p>
            </div>
            <Button asChild size="lg" className="shrink-0">
              <Link href={orderHref}>Commander</Link>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
