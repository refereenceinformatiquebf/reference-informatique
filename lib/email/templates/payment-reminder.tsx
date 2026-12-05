import { Button, Text } from "@react-email/components";
import { EmailLayout, emailButtonStyle, emailTextStyle } from "./layout";
import type { DeliveryMode } from "@/lib/catalog/types";
import { reminderDeliveryLine } from "@/lib/checkout/reminder-message";
import { formatPrice } from "@/lib/format";
import { supportPaymentMessage, supportWhatsappLink } from "@/lib/support";

/**
 * Relance d'une commande dont le paiement n'a pas été terminé. Un seul
 * rappel par commande, jamais de pression : le client reprend en un clic ou
 * ignore le message. Même rédaction que le message WhatsApp de l'équipe
 * (lib/checkout/reminder-message.ts).
 */
export function PaymentReminderEmail({
  clientName,
  clientEmail,
  productName,
  amount,
  quantity = 1,
  trackUrl,
  licence = false,
  delivery,
  orderedOn,
}: {
  clientName: string;
  /** Adresse qui reçoit ce message : c'est là que l'achat sera envoyé. */
  clientEmail?: string;
  productName: string;
  amount: number;
  quantity?: number;
  /** Lien personnel de la commande : on y reprend le paiement en un clic. */
  trackUrl: string;
  /** Produit livré par licence (le pack) : le pied de page donne l'assistance dédiée. */
  licence?: boolean;
  /** Mode de remise du produit, pour dire ce que le client reçoit après paiement. */
  delivery?: DeliveryMode;
  /** Date de la commande, déjà formatée : elle remplit le message d'assistance. */
  orderedOn?: string;
}) {
  const label = quantity > 1 ? `${quantity} × ${productName}` : productName;
  const mode: DeliveryMode | undefined =
    delivery ?? (licence ? "licence-edn" : undefined);
  return (
    <EmailLayout
      preview={`Votre commande vous attend — ${productName}`}
      heading="Votre commande vous attend"
      supportHref={
        licence
          ? supportWhatsappLink(supportPaymentMessage(clientName, orderedOn))
          : undefined
      }
    >
      <Text style={emailTextStyle}>Bonjour {clientName},</Text>
      <Text style={emailTextStyle}>
        Nous avons bien reçu votre commande du produit <strong>{label}</strong>{" "}
        ({formatPrice(amount)}).
      </Text>
      <Text style={emailTextStyle}>
        Vous n&apos;avez pas encore finalisé le paiement. Votre commande est
        prête, mais le paiement n&apos;est pas encore terminé : vous pouvez le
        finaliser en un clic, au même prix.
      </Text>
      <Button href={trackUrl} style={emailButtonStyle}>
        Finaliser le paiement
      </Button>
      <Text style={{ ...emailTextStyle, marginTop: 22 }}>
        {reminderDeliveryLine(mode, clientEmail ?? null)}
      </Text>
      <Text style={{ ...emailTextStyle, marginTop: 8, fontSize: 13 }}>
        Vous avez déjà payé ? Ignorez ce message : votre accès arrive tout seul
        dès que le paiement est confirmé. Une difficulté avec le paiement ?
        Répondez simplement à cet email, ou écrivez-nous sur WhatsApp : nous
        vous aidons tout de suite.
      </Text>
    </EmailLayout>
  );
}
