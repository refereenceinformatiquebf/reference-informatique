import { Button, Text } from "@react-email/components";
import {
  EMAIL_COLORS,
  EmailLayout,
  emailButtonStyle,
  emailStrongStyle,
  emailTextStyle,
} from "./layout";

/** E-mail de remise d'une attestation de participation (le PDF est en pièce jointe). */
export function AttestationDeliveryEmail({
  clientName,
  formation,
  code,
  verifyUrl,
}: {
  clientName: string;
  formation: string;
  code: string;
  verifyUrl: string;
}) {
  return (
    <EmailLayout
      preview={`Votre attestation de participation — ${formation}`}
      heading="Votre attestation de participation"
    >
      <Text style={emailTextStyle}>Bonjour {clientName},</Text>
      <Text style={emailTextStyle}>
        Merci d&apos;avoir suivi la formation{" "}
        <strong style={emailStrongStyle}>{formation}</strong>. Votre attestation
        de participation est jointe à cet email, au format PDF.
      </Text>
      <Text style={emailTextStyle}>
        Elle porte un code de vérification et un QR code : toute personne à qui
        vous la remettez peut en contrôler l&apos;authenticité en ligne.
      </Text>
      <Text
        style={{
          ...emailTextStyle,
          backgroundColor: EMAIL_COLORS.brandSoft,
          borderRadius: 8,
          padding: "12px 16px",
        }}
      >
        Code de vérification : <strong style={emailStrongStyle}>{code}</strong>
      </Text>
      <Button href={verifyUrl} style={emailButtonStyle}>
        Voir mon attestation en ligne
      </Button>
    </EmailLayout>
  );
}
