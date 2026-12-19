import { Inter, Plus_Jakarta_Sans } from "next/font/google";

// Typographie des pages de vente (règles .pack-type dans app/globals.css) : titres en
// Plus Jakarta Sans, texte en Inter, chargées sur les pages de la clé seulement.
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

/** Classes à poser sur le conteneur d'une page de la clé. */
export const keyTypeClass = `pack-type ${headingFont.variable} ${bodyFont.variable}`;
