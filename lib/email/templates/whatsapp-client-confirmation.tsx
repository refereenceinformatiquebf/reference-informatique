import { Text } from "@react-email/components";
import {
  EMAIL_COLORS,
  EmailLayout,
  emailStrongStyle,
  emailTextStyle,
} from "./layout";
import { OtherServicesBlock } from "./other-services";
import type { OtherServiceItem } from "@/lib/whatsapp-clients/other-services";

const label = {
  color: "#8795ad",
  fontSize: 11,
  letterSpacing: "0.06em",
  textTransform: "uppercase" as const,
  margin: "0 0 2px",
};

/**
 * E-mail de confirmation d'un service rendu à un client guidé sur WhatsApp (base « Clients
 * WhatsApp »). Il garde la trace du service ; le reçu est un autre message. Il présente aussi
 * les autres services de l'entreprise.
 */
export function WhatsappClientConfirmationEmail({
  firstName,
  serviceName,
  dateLabel,
  amountLabel,
  otherServices,
  servicesUrl,
  shopUrl,
}: {
  firstName: string;
  serviceName: string;
  /** Jour du service, déjà formaté (« 10 décembre 2026 »). */
  dateLabel: string;
  /** Montant réglé, déjà formaté (« 4 000 F CFA »), ou null s'il n'est pas connu. */
  amountLabel: string | null;
  otherServices: OtherServiceItem[];
  servicesUrl: string;
  shopUrl: string;
}) {
  return (
    <EmailLayout
      preview="Merci pour votre confiance : voici le récapitulatif de votre service."
      heading="Merci pour votre confiance"
    >
      <Text style={emailTextStyle}>Bonjour {firstName},</Text>
      <Text style={emailTextStyle}>
        Voici le récapitulatif du service dont vous avez bénéficié avec
        Référence Informatique :
      </Text>
      <div
        style={{
          backgroundColor: EMAIL_COLORS.page,
          borderRadius: 10,
          padding: "16px 18px",
          margin: "0 0 18px",
        }}
      >
        <Text style={label}>Service</Text>
        <Text
          style={{
            ...emailTextStyle,
            ...emailStrongStyle,
            fontSize: 16,
            margin: "0 0 12px",
          }}
        >
          {serviceName}
        </Text>
        <Text style={label}>Date</Text>
        <Text
          style={{
            ...emailTextStyle,
            ...emailStrongStyle,
            margin: amountLabel ? "0 0 12px" : 0,
          }}
        >
          {dateLabel}
        </Text>
        {amountLabel ? (
          <>
            <Text style={label}>Montant réglé</Text>
            <Text style={{ ...emailTextStyle, ...emailStrongStyle, margin: 0 }}>
              {amountLabel}
            </Text>
          </>
        ) : null}
      </div>
      <Text style={emailTextStyle}>
        Conservez cet email : il garde la trace de votre service. Besoin
        d&apos;un reçu de paiement ? Répondez simplement à cet email et nous
        vous l&apos;envoyons.
      </Text>
      <OtherServicesBlock
        items={otherServices}
        servicesUrl={servicesUrl}
        shopUrl={shopUrl}
      />
    </EmailLayout>
  );
}
