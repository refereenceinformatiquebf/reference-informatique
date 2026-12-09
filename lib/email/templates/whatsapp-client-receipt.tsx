import { Text } from "@react-email/components";
import {
  EMAIL_COLORS,
  EmailLayout,
  emailStrongStyle,
  emailTextStyle,
} from "./layout";
import { OtherServicesBlock } from "./other-services";
import type { OtherServiceItem } from "@/lib/whatsapp-clients/other-services";

/**
 * E-mail de remise du reçu de paiement d'un client WhatsApp (le PDF est en pièce jointe), avec
 * la présentation des autres services de l'entreprise.
 */
export function WhatsappClientReceiptEmail({
  firstName,
  serviceName,
  amountLabel,
  receiptNumber,
  otherServices,
  servicesUrl,
  shopUrl,
}: {
  firstName: string;
  serviceName: string;
  amountLabel: string;
  receiptNumber: string;
  otherServices: OtherServiceItem[];
  servicesUrl: string;
  shopUrl: string;
}) {
  return (
    <EmailLayout
      preview={`Votre reçu de paiement ${receiptNumber}`}
      heading="Votre reçu de paiement"
    >
      <Text style={emailTextStyle}>Bonjour {firstName},</Text>
      <Text style={emailTextStyle}>
        Voici le reçu de votre paiement de{" "}
        <strong style={emailStrongStyle}>{amountLabel}</strong> pour{" "}
        <strong style={emailStrongStyle}>{serviceName}</strong>. Il est joint à
        cet email, au format PDF.
      </Text>
      <Text
        style={{
          ...emailTextStyle,
          backgroundColor: EMAIL_COLORS.brandSoft,
          borderRadius: 8,
          padding: "12px 16px",
        }}
      >
        Reçu n° <strong style={emailStrongStyle}>{receiptNumber}</strong>
      </Text>
      <Text style={emailTextStyle}>
        Conservez-le : il atteste de votre paiement.
      </Text>
      <OtherServicesBlock
        items={otherServices}
        servicesUrl={servicesUrl}
        shopUrl={shopUrl}
      />
    </EmailLayout>
  );
}
