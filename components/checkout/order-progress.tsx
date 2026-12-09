import { IconCoche, IconCroix } from "@/components/icons";
import type { ProgressState, ProgressStep } from "@/lib/checkout/progress";
import { cn } from "@/lib/utils";

const DOT: Record<ProgressState, string> = {
  done: "bg-success-bg text-success-text",
  current: "bg-brand text-brand-contrast",
  todo: "bg-paper-raised text-ink-faint border border-line-strong",
  stopped: "bg-danger-bg text-danger-text",
};

const STATE_WORD: Record<ProgressState, string> = {
  done: "terminée",
  current: "en cours",
  todo: "à venir",
  stopped: "interrompue",
};

/**
 * Où en est la commande, d'un coup d'œil : trois étapes reliées. Le texte sous
 * chaque pastille suffit à comprendre sans couleur (accessibilité).
 */
export function OrderProgress({
  steps,
  className,
}: {
  steps: ProgressStep[];
  className?: string;
}) {
  return (
    <ol
      aria-label="Avancement de la commande"
      className={cn("grid grid-cols-3 gap-2", className)}
    >
      {steps.map((step, index) => (
        <li
          key={step.key}
          className="relative flex min-w-0 flex-col items-center text-center"
          aria-current={step.state === "current" ? "step" : undefined}
        >
          {index > 0 ? (
            <span
              aria-hidden
              className={cn(
                "absolute top-[1.0625rem] right-1/2 h-0.5 w-full",
                steps[index - 1].state === "done" && step.state !== "todo"
                  ? "bg-success/40"
                  : "bg-line-strong",
              )}
            />
          ) : null}
          <span
            aria-hidden
            className={cn(
              "relative z-10 flex size-9 items-center justify-center rounded-full text-sm font-semibold",
              DOT[step.state],
              step.state === "current" &&
                "shadow-action motion-safe:animate-pulse",
            )}
          >
            {step.state === "done" ? (
              <IconCoche size={18} />
            ) : step.state === "stopped" ? (
              <IconCroix size={18} />
            ) : (
              index + 1
            )}
          </span>
          <span className="text-ink mt-2 text-[0.8125rem] leading-tight font-semibold">
            {step.label}
            <span className="sr-only"> : {STATE_WORD[step.state]}</span>
          </span>
          <span className="text-ink-soft mt-0.5 text-xs leading-snug">
            {step.hint}
          </span>
        </li>
      ))}
    </ol>
  );
}
