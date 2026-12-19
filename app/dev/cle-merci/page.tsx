import { notFound } from "next/navigation";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { KeyThanks } from "@/components/key/key-thanks";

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

/**
 * Fixture de la page de remerciement de la clé : fausses données, sans commande ni base.
 * Exclue de la production. /dev/cle-merci
 */
export default function KeyThanksFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className={`pack-type ${headingFont.variable} ${bodyFont.variable}`}>
      <KeyThanks
        firstName="Awa"
        reference="3F9A1C7B"
        quantity={2}
        total={24000}
        city="Bobo-Dioulasso"
        address="Secteur 22, près du marché, derrière la pharmacie"
        wish="le dimanche 27 décembre 2026"
        whatsappHref="https://wa.me/22675789737?text=Bonjour"
        backHref="/cle-formations-completes"
      />
    </div>
  );
}
