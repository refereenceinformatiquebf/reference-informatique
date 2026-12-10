import { formatPrice } from "@/lib/format";
import type { ChartBucket } from "@/lib/assistant/dashboard";

const shortDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const longDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

/**
 * Chiffre d'affaires de la période, jour par jour : commandes manuelles (bleu) et clients WhatsApp
 * (vert) EMPILÉS dans la même barre. SVG pur (aucune bibliothèque, aucun JavaScript côté
 * navigateur), infobulle par barre et résumé pour les lecteurs d'écran.
 */
export function RevenueSplitChart({ buckets }: { buckets: ChartBucket[] }) {
  const totals = buckets.map((bucket) => bucket.manual + bucket.whatsapp);
  const max = Math.max(...totals, 1);
  const manualTotal = buckets.reduce((sum, bucket) => sum + bucket.manual, 0);
  const whatsappTotal = buckets.reduce(
    (sum, bucket) => sum + bucket.whatsapp,
    0,
  );

  if (manualTotal + whatsappTotal === 0) {
    return (
      <p className="text-ink-soft py-10 text-center text-sm">
        Aucun chiffre d&apos;affaires sur cette période. Une commande payée ou
        un client WhatsApp avec un montant apparaît ici.
      </p>
    );
  }

  const width = 600;
  const height = 170;
  const gap = buckets.length > 40 ? 1 : 3;
  const barWidth = (width - gap * (buckets.length - 1)) / buckets.length;
  const scale = (value: number) => (value / max) * height;

  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height + 22}`}
        role="img"
        aria-label={`Chiffre d'affaires : ${formatPrice(manualTotal)} de commandes manuelles et ${formatPrice(whatsappTotal)} de clients WhatsApp, soit ${formatPrice(manualTotal + whatsappTotal)}.`}
        className="h-auto w-full"
      >
        {buckets.map((bucket, index) => {
          const x = index * (barWidth + gap);
          const manualHeight = scale(bucket.manual);
          const whatsappHeight = scale(bucket.whatsapp);
          const label =
            bucket.date === bucket.lastDate
              ? longDay(bucket.date)
              : `${longDay(bucket.date)} au ${longDay(bucket.lastDate)}`;
          const total = bucket.manual + bucket.whatsapp;
          return (
            <g key={bucket.date}>
              <title>
                {`${label} : ${formatPrice(total)} (commandes manuelles ${formatPrice(bucket.manual)}, WhatsApp ${formatPrice(bucket.whatsapp)})`}
              </title>
              {total === 0 ? (
                <rect
                  x={x}
                  y={height - 1}
                  width={barWidth}
                  height={1}
                  className="fill-line"
                />
              ) : (
                <>
                  {bucket.manual > 0 ? (
                    <rect
                      x={x}
                      y={height - manualHeight}
                      width={barWidth}
                      height={Math.max(2, manualHeight)}
                      className="fill-brand"
                    />
                  ) : null}
                  {bucket.whatsapp > 0 ? (
                    <rect
                      x={x}
                      y={height - manualHeight - whatsappHeight}
                      width={barWidth}
                      height={Math.max(2, whatsappHeight)}
                      className="fill-green-600"
                    />
                  ) : null}
                </>
              )}
            </g>
          );
        })}
        <text x={0} y={height + 16} className="fill-ink-faint text-[10px]">
          {shortDay(buckets[0].date)}
        </text>
        <text
          x={width}
          y={height + 16}
          textAnchor="end"
          className="fill-ink-faint text-[10px]"
        >
          Aujourd&apos;hui
        </text>
      </svg>
      <figcaption className="text-ink-soft mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="bg-brand inline-block size-2.5 rounded-sm"
            aria-hidden
          />
          Commandes manuelles
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block size-2.5 rounded-sm bg-green-600"
            aria-hidden
          />
          Clients WhatsApp
        </span>
        <span className="text-ink-faint">
          Jour le plus fort : {formatPrice(max)}.
        </span>
      </figcaption>
    </figure>
  );
}
