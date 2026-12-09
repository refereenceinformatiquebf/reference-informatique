import { Text } from "@react-email/components";
import {
  EMAIL_COLORS,
  EmailLayout,
  emailStrongStyle,
  emailTextStyle,
} from "./layout";
import { formatPrice } from "@/lib/format";

/** E-mail de remise d'un reçu de paiement (le PDF est en pièce jointe). */
export function ReceiptDeliveryEmail({
  clientName,
  productName,
  amount,
  receiptNumber,
}: {
  clientName: string;
  productName: string;
  amount: number;
  receiptNumber: string;
}) {
  return (
    <EmailLayout
      preview={`Votre reçu de paiement ${receiptNumber}`}
      heading="Votre reçu de paiement"
    >
      <Text style={emailTextStyle}>Bonjour {clientName},</Text>
      <Text style={emailTextStyle}>
        Voici le reçu de votre paiement de{" "}
        <strong style={emailStrongStyle}>{formatPrice(amount)}</strong> pour{" "}
        <strong style={emailStrongStyle}>{productName}</strong>. Il est joint à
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
        Conservez-le : il atteste du paiement de votre commande.
      </Text>
    </EmailLayout>
  );
}
