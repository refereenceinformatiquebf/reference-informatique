/**
 * Les mots des avis d'absence envoyés au propriétaire. Pur : l'e-mail et les tests lisent la même chose.
 */
import type { OwnerNotice } from "./report-flow";
import {
  OPEN_END,
  addDays,
  countDays,
  dayLabel,
  dayOf,
  daysLabel,
  periodLabel,
  untilLabel,
} from "./rules";

export type NoticeCopy = {
  subject: string;
  paragraphs: string[];
  /** La liste des commandes qui attendent est-elle montrée ? */
  showWaiting: boolean;
};

export function noticeCopy({
  kind,
  assistantName: name,
  absence,
  waiting,
}: OwnerNotice): NoticeCopy {
  const { start, end, reason, byOwner } = absence;
  const period = periodLabel(start, end);
  const days = daysLabel(countDays(start, end));
  const why = reason ? [`Motif indiqué : « ${reason} ».`] : [];
  const cover =
    end === OPEN_END
      ? `C'est vous qui recevez les commandes à relancer (à 9 h, 13 h et 19 h), jusqu'à ce que vous réactiviez ${name} depuis la page Équipe.`
      : `Pendant ce temps, c'est vous qui recevez les commandes à relancer (à 9 h, 13 h et 19 h). À partir du ${dayLabel(addDays(end, 1))}, elles reviennent automatiquement à ${name}.`;
  const nothing = "Aucune commande n'attend de relance en ce moment.";

  if (kind === "paused") {
    const until = start === end ? "pour aujourd'hui" : untilLabel(end);
    return {
      subject: `${name} est en pause ${until}`,
      paragraphs: [
        `Vous avez mis ${name} en pause ${until}.`,
        ...why,
        cover,
        ...(waiting.length === 0 ? [nothing] : []),
      ],
      showWaiting: true,
    };
  }
  if (kind === "declared" || kind === "started") {
    const starting = kind === "started" || start <= dayOf(absence.createdAt);
    return {
      subject:
        kind === "started"
          ? `${name} est indisponible à partir d'aujourd'hui`
          : !starting
            ? `${name} sera indisponible ${period}`
            : start === end
              ? `${name} est indisponible aujourd'hui`
              : `${name} est indisponible jusqu'au ${dayLabel(end)}`,
      paragraphs: [
        kind === "started"
          ? `L'absence prévue ${period} (${days}) commence aujourd'hui.`
          : `${name} a déclaré une absence ${period} (${days}).`,
        ...why,
        cover,
        ...(starting && waiting.length === 0 ? [nothing] : []),
      ],
      showWaiting: starting,
    };
  }
  if (kind === "cancelled") {
    return {
      subject: `${name} a annulé son absence`,
      paragraphs: [
        `L'absence prévue ${period} n'aura pas lieu.`,
        `Rien ne change : les commandes à relancer continuent d'arriver chez ${name}.`,
      ],
      showWaiting: false,
    };
  }
  const back = `Les commandes à relancer reviennent à ${name} dès maintenant : vous n'avez plus rien à faire.`;
  return {
    subject: `${name} est de retour`,
    paragraphs:
      kind === "returned"
        ? [`${name} a mis fin à son absence, prévue ${period}.`, back]
        : [
            byOwner
              ? `La pause ${period} est terminée.`
              : `L'absence ${period} est terminée.`,
            back,
            waiting.length === 0
              ? nothing
              : `${waiting.length > 1 ? `${waiting.length} commandes attendent` : "1 commande attend"} encore une relance : la liste vient d'être envoyée à ${name}.`,
          ],
    showWaiting: false,
  };
}
