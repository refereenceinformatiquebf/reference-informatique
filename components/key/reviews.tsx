import { IconCoche } from "@/components/icons";
import { Container } from "@/components/ui/section";
import { REVIEWS, REVIEWS_COPY } from "@/lib/key-order/reviews";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

/** Fonds des pastilles d'initiales : assez foncés pour des lettres blanches. */
const COLORS = [
  "#1565C0",
  "#2E7D32",
  "#C43E1C",
  "#6A1B9A",
  "#00695C",
  "#AD1457",
  "#8D4A00",
  "#283593",
];

const initials = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .join("");

function Cards({ copy }: { copy?: boolean }) {
  return (
    // La seconde liste ne sert qu'à boucler sans coupure : les lecteurs d'écran l'ignorent.
    <ul aria-hidden={copy || undefined} className="flex gap-3 pr-3">
      {REVIEWS.map((review, index) => (
        <li
          key={review.name}
          className="border-line bg-paper w-[17rem] shrink-0 rounded-xl border p-4 text-left sm:w-72"
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
              style={{ background: COLORS[index % COLORS.length] }}
            >
              {initials(review.name)}
            </span>
            <div className="min-w-0">
              <p className="text-ink truncate text-sm font-semibold">
                {review.name}
              </p>
              <p className="text-success-text flex items-center gap-1 text-xs font-medium">
                <IconCoche size={12} />
                {REVIEWS_COPY.source}
              </p>
            </div>
          </div>
          <p className="text-ink mt-3 text-[0.9375rem] leading-[1.6]">
            {fr(review.text)}
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Les avis en cartes qui défilent (arrêt au survol ou au toucher ; sans animation, on fait glisser
 * à la main). `children` vient sous le bandeau : bouton de commande, reçus d'expédition.
 */
export function KeyReviews({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <section aria-labelledby="avis" className={cn("py-10 sm:py-14", className)}>
      <Container className="text-center">
        <h2
          id="avis"
          className="text-ink text-[1.5rem] leading-tight sm:text-[1.875rem]"
        >
          {fr(REVIEWS_COPY.title)}
        </h2>
        <p className="text-ink-soft mx-auto mt-2 max-w-xl leading-[1.65]">
          {fr(REVIEWS_COPY.lead)}
        </p>
      </Container>
      <div className="key-reviews mt-6">
        <div>
          <Cards />
          <Cards copy />
        </div>
      </div>
      {children}
    </section>
  );
}
