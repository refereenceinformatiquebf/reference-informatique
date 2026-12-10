import { Link, Text } from "@react-email/components";
import {
  EmailLayout,
  EMAIL_COLORS,
  emailStrongStyle,
  emailTextStyle,
} from "./layout";
import { formatPrice } from "@/lib/format";

export interface PendingOrderDigestRow {
  reference: string;
  clientName: string;
  clientPhone: string | null;
  clientCountry: string | null;
  clientEmail: string | null;
  productName: string;
  amount: number;
  status: "EN_ATTENTE" | "ECHOUE";
  createdAgo: string;
  whatsappUrl: string | null;
  adminUrl: string;
}

const rowBox = {
  border: `1px solid ${EMAIL_COLORS.line}`,
  borderRadius: 10,
  padding: "14px 16px",
  marginBottom: 12,
};

const whatsappButton = {
  display: "inline-block",
  backgroundColor: "#15803d",
  color: "#ffffff",
  fontWeight: 700,
  textDecoration: "none",
  borderRadius: 8,
  padding: "9px 14px",
};

/** Rapport 9h/13h/19h des commandes non finalisées (voir lib/checkout/call-digest.ts) — relance manuelle par téléphone/WhatsApp. */
/**
 * `audience` « assistant » : le rapport que reçoit l'assistant. Même mise en page, mais le texte rappelle que
 * le paiement a été vérifié et le lien mène à SON espace (jamais à l'administration).
 */
export function PendingOrdersDigestEmail({
  rows,
  audience = "admin",
  note,
}: {
  rows: PendingOrderDigestRow[];
  audience?: "admin" | "assistant";
  /** Encadré en tête : pourquoi ce destinataire reçoit ce rapport (assistant absent). */
  note?: string;
}) {
  if (rows.length === 0) {
    return (
      <EmailLayout
        preview="Aucune commande en attente à relancer"
        heading="Rien à signaler"
      >
        <Text style={emailTextStyle}>
          Aucune nouvelle commande en attente à relancer pour le moment. Le
          système de rappel fonctionne normalement.
        </Text>
      </EmailLayout>
    );
  }

  return (
    <EmailLayout
      preview={`${rows.length} commande${rows.length > 1 ? "s" : ""} en attente à relancer`}
      heading={`${rows.length} commande${rows.length > 1 ? "s" : ""} en attente à relancer`}
    >
      {note ? (
        <Text
          style={{
            ...emailTextStyle,
            backgroundColor: "#fef3c7",
            color: "#78350f",
            borderRadius: 10,
            padding: "12px 14px",
          }}
        >
          {note}
        </Text>
      ) : null}
      <Text style={emailTextStyle}>
        {audience === "assistant"
          ? "Le paiement de chacune de ces commandes a été vérifié : ces clients n'ont pas payé. "
          : "Ces commandes n'ont pas encore été payées. "}
        Un clic sur « Relancer sur WhatsApp » ouvre la conversation avec le
        message complet déjà rédigé : le nom du client, son produit, le lien
        pour finaliser le paiement et l&apos;adresse mail où il recevra son
        achat.
      </Text>
      {rows.map((r) => (
        <div key={r.reference} style={rowBox}>
          <Text style={{ ...emailTextStyle, margin: "0 0 4px" }}>
            <strong style={emailStrongStyle}>{r.clientName}</strong>{" "}
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: r.status === "ECHOUE" ? "#b91c1c" : "#b45309",
              }}
            >
              {r.status === "ECHOUE" ? "· Échec de paiement" : "· En attente"}
            </span>
          </Text>
          <Text style={{ ...emailTextStyle, margin: "0 0 4px", fontSize: 13 }}>
            {r.reference} · {r.productName} ·{" "}
            <strong style={{ color: EMAIL_COLORS.brand }}>
              {formatPrice(r.amount)}
            </strong>
          </Text>
          <Text style={{ ...emailTextStyle, margin: "0 0 4px", fontSize: 13 }}>
            {r.clientPhone ?? "—"}
            {r.clientCountry ? ` · ${r.clientCountry}` : ""}
            {r.clientEmail ? ` · ${r.clientEmail}` : ""}
          </Text>
          <Text style={{ ...emailTextStyle, margin: "0 0 8px", fontSize: 12 }}>
            Créée {r.createdAgo}
          </Text>
          <Text style={{ ...emailTextStyle, margin: 0, fontSize: 13 }}>
            {r.whatsappUrl ? (
              <>
                <Link href={r.whatsappUrl} style={whatsappButton}>
                  Relancer sur WhatsApp
                </Link>
                {"  "}
              </>
            ) : (
              <span style={{ color: EMAIL_COLORS.inkSoft }}>
                Pas de numéro WhatsApp.{" "}
              </span>
            )}
            <Link
              href={r.adminUrl}
              style={{ color: EMAIL_COLORS.brand, fontWeight: 700 }}
            >
              {audience === "assistant"
                ? "Ouvrir mes relances"
                : "Ouvrir la commande"}
            </Link>
          </Text>
        </div>
      ))}
    </EmailLayout>
  );
}
