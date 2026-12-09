import { Button, Hr, Link, Text } from "@react-email/components";
import {
  EMAIL_COLORS,
  emailButtonStyle,
  emailStrongStyle,
  emailTextStyle,
} from "./layout";
import type { OtherServiceItem } from "@/lib/whatsapp-clients/other-services";

/**
 * Bloc « Nos autres services » des e-mails aux clients WhatsApp. Les lignes viennent du
 * catalogue réel (voir lib/whatsapp-clients/other-services.ts) : ce gabarit n'écrit aucune
 * promesse de lui-même.
 */
export function OtherServicesBlock({
  items,
  servicesUrl,
  shopUrl,
}: {
  items: OtherServiceItem[];
  servicesUrl: string;
  shopUrl: string;
}) {
  if (items.length === 0) return null;
  return (
    <>
      <Hr style={{ borderColor: EMAIL_COLORS.line, margin: "26px 0 22px" }} />
      <Text
        style={{
          ...emailTextStyle,
          color: EMAIL_COLORS.ink,
          fontFamily: "'DM Serif Display', Georgia, 'Times New Roman', serif",
          fontSize: 20,
          lineHeight: "26px",
          margin: "0 0 6px",
        }}
      >
        Nos autres services
      </Text>
      <Text style={emailTextStyle}>
        Référence Informatique vous accompagne aussi dans d&apos;autres domaines
        :
      </Text>
      {items.map((item) => (
        <Text
          key={item.title}
          style={{
            ...emailTextStyle,
            fontSize: 14,
            lineHeight: "21px",
            margin: "0 0 10px",
          }}
        >
          <Link
            href={item.href}
            style={{
              ...emailStrongStyle,
              color: EMAIL_COLORS.brand,
              textDecoration: "none",
            }}
          >
            {item.title}
          </Link>
          <br />
          {item.text}
        </Text>
      ))}
      <Button href={servicesUrl} style={emailButtonStyle}>
        Découvrir nos services
      </Button>
      <Text style={{ ...emailTextStyle, fontSize: 13, margin: "14px 0 0" }}>
        Ou parcourez{" "}
        <Link href={shopUrl} style={{ color: EMAIL_COLORS.brand }}>
          notre boutique
        </Link>
        .
      </Text>
    </>
  );
}
