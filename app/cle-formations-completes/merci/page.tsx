import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { keyTypeClass } from "@/components/key/fonts";
import { KeyThanks } from "@/components/key/key-thanks";
import { MetaEvent } from "@/components/marketing/meta-event";
import { isOrderIdShape } from "@/lib/checkout/rules";
import {
  KEY_PATH,
  KEY_SLUG,
  confirmationMessage,
  wishFromNote,
} from "@/lib/key-order/rules";
import { POSITION_PREFIX, splitAddress } from "@/lib/key-order/delivery";
import { productParams } from "@/lib/meta-pixel";
import { prisma } from "@/lib/prisma/client";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Commande enregistrée",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Page de remerciement : le numéro de commande est dans l'adresse (impossible à deviner). On n'y montre
 * ni numéro de téléphone ni adresse e-mail, seulement ce que le client vient de saisir.
 */
export default async function KeyThanksPage({
  searchParams,
}: PageProps<"/cle-formations-completes/merci">) {
  const raw = (await searchParams).commande;
  const id = Array.isArray(raw) ? raw[0] : raw;
  if (!isOrderIdShape(id)) redirect(KEY_PATH);

  const order = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      quantity: true,
      amount: true,
      channel: true,
      shippingCity: true,
      shippingAddress: true,
      internalNote: true,
      product: { select: { slug: true, name: true } },
      profile: { select: { name: true } },
    },
  });
  // Une autre commande (ou un autre produit) n'a rien à faire sur cette page.
  if (
    !order ||
    order.product?.slug !== KEY_SLUG ||
    order.channel !== "WHATSAPP" ||
    !order.shippingCity ||
    !order.shippingAddress
  ) {
    redirect(KEY_PATH);
  }

  const firstName = order.profile.name.split(" ")[0] || order.profile.name;
  const reference = order.id.slice(0, 8).toUpperCase();
  const wish = wishFromNote(order.internalNote) ?? "le plus tôt possible";
  // Le client voit son quartier ; le lien de sa position part avec son message à l'équipe.
  const place = splitAddress(order.shippingAddress);

  return (
    <div className={keyTypeClass}>
      <MetaEvent
        name="InitiateCheckout"
        params={productParams({
          slug: KEY_SLUG,
          name: order.product.name,
          price: order.amount,
        })}
        eventId={`${order.id}-initiate`}
        onceKey={`len-key-initiate-${order.id}`}
      />
      <KeyThanks
        firstName={firstName}
        reference={reference}
        quantity={order.quantity}
        total={order.amount}
        city={order.shippingCity}
        address={place.map ? `${place.text} (position partagée)` : place.text}
        wish={wish}
        backHref={KEY_PATH}
        whatsappHref={whatsappLink(
          confirmationMessage({
            reference,
            firstName,
            quantity: order.quantity,
            city: order.shippingCity,
            address: place.map
              ? `${place.text}\n${POSITION_PREFIX}${place.map}`
              : place.text,
            wish,
          }),
        )}
      />
    </div>
  );
}
