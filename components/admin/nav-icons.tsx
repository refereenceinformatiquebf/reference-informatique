import type { AdminIconKey } from "@/lib/admin/nav";
import {
  IconAlerte,
  IconBouclier,
  IconCalendrier,
  IconCertificat,
  IconCle,
  IconCommande,
  IconDevis,
  IconEtoile,
  IconGlobe,
  IconEclair,
  IconGroupe,
  IconJournal,
  IconLivraison,
  IconMail,
  IconMessage,
  IconPack,
  IconPlus,
  IconPortefeuille,
  IconPouls,
  IconReglages,
  IconService,
  IconTableauDeBord,
  IconUtilisateur,
  IconWhatsapp,
  type IconProps,
} from "@/components/icons";

/** Clé d'entrée de menu -> dessin. Mapping explicite : une clé inconnue est une erreur TypeScript. */
const ICONS: Record<AdminIconKey, (props: IconProps) => React.ReactElement> = {
  tableau: IconTableauDeBord,
  commandes: IconCommande,
  clients: IconGroupe,
  acces: IconCle,
  licences: IconEclair,
  produits: IconPack,
  services: IconService,
  temoignages: IconEtoile,
  devis: IconDevis,
  messages: IconMessage,
  parametres: IconReglages,
  emails: IconMail,
  journal: IconJournal,
  admins: IconUtilisateur,
  securite: IconBouclier,
  etat: IconPouls,
  livraison: IconLivraison,
  whatsapp: IconWhatsapp,
  attestations: IconCertificat,
  equipe: IconGroupe,
  relances: IconWhatsapp,
  nouvelle: IconPlus,
  clientsWhatsapp: IconGroupe,
  commission: IconPortefeuille,
  disponibilite: IconCalendrier,
  modeTest: IconGlobe,
};

export function AdminIcon({
  name,
  size = 20,
  className,
}: {
  name: AdminIconKey;
  size?: number;
  className?: string;
}) {
  const Icon = ICONS[name] ?? IconAlerte;
  return <Icon size={size} className={className} />;
}
