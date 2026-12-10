import { Button, Link, Text } from "@react-email/components";
import {
  EmailLayout,
  EMAIL_COLORS,
  emailButtonStyle,
  emailStrongStyle,
  emailTextStyle,
} from "./layout";
import type { PendingOrderDigestRow } from "./pending-orders-digest";
import { formatPrice } from "@/lib/format";

const MAX_ROWS = 15;

const rowBox = {
  border: `1px solid ${EMAIL_COLORS.line}`,
  borderRadius: 10,
  padding: "12px 14px",
  marginBottom: 10,
};

/** Avis d'absence d'un assistant, envoyé au propriétaire (textes : lib/availability/notice-copy.ts). */
export function AssistantAbsenceEmail({
  heading,
  paragraphs,
  waiting,
  adminUrl,
}: {
  heading: string;
  paragraphs: string[];
  /** Commandes à relancer à montrer (vide : pas de liste). */
  waiting: PendingOrderDigestRow[];
  adminUrl: string;
}) {
  const hidden = waiting.length - MAX_ROWS;
  return (
    <EmailLayout preview={heading} heading={heading}>
      {paragraphs.map((text) => (
        <Text key={text} style={emailTextStyle}>
          {text}
        </Text>
      ))}
      {waiting.length > 0 ? (
        <>
          <Text style={{ ...emailTextStyle, ...emailStrongStyle }}>
            À relancer en ce moment ({waiting.length})
          </Text>
          {waiting.slice(0, MAX_ROWS).map((row) => (
            <div key={row.reference} style={rowBox}>
              <Text style={{ ...emailTextStyle, margin: "0 0 2px" }}>
                <strong style={emailStrongStyle}>{row.clientName}</strong>
              </Text>
              <Text
                style={{ ...emailTextStyle, margin: "0 0 6px", fontSize: 13 }}
              >
                {row.productName} · {formatPrice(row.amount)}
                {row.clientPhone ? ` · ${row.clientPhone}` : ""}
              </Text>
              <Text style={{ ...emailTextStyle, margin: 0, fontSize: 13 }}>
                {row.whatsappUrl ? (
                  <>
                    <Link
                      href={row.whatsappUrl}
                      style={{ color: "#15803d", fontWeight: 700 }}
                    >
                      Relancer sur WhatsApp
                    </Link>

                    <span style={{ color: EMAIL_COLORS.inkSoft }}>
                      &nbsp;&nbsp;·&nbsp;&nbsp;
                    </span>
                  </>
                ) : null}
                <Link
                  href={row.adminUrl}
                  style={{ color: EMAIL_COLORS.brand, fontWeight: 700 }}
                >
                  Ouvrir la commande
                </Link>
              </Text>
            </div>
          ))}
          {hidden > 0 ? (
            <Text style={emailTextStyle}>
              Et {hidden} autre{hidden > 1 ? "s" : ""}, à retrouver dans
              l&apos;administration.
            </Text>
          ) : null}
        </>
      ) : null}
      <Button href={adminUrl} style={emailButtonStyle}>
        Voir dans l&apos;administration
      </Button>
    </EmailLayout>
  );
}
