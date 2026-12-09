import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import {
  IconFleche,
  IconPlus,
  IconRecherche,
  IconTendance,
} from "@/components/icons";
import { cn } from "@/lib/utils";

/**
 * Briques de l'administration — mêmes jetons et même ton que le reste du
 * site (charte Boulga AI). Aucune n'a besoin de JavaScript côté navigateur :
 * ce sont des composants serveur.
 *
 * Structure inspirée du tableau de bord SasPay : en-tête + actions, grandes
 * cartes aérées (rayon 20), tuiles de chiffres teintées, listes « récentes »
 * en lignes avec rond d'icône, montant et pastille d'état.
 */

/* ============================== Boutons ============================== */

type ActionVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  /** Vert WhatsApp : réservé aux actions WhatsApp. */
  | "whatsapp";

/** Classes d'un bouton d'action : réutilisable sur un <button> ou un <Link>. */
export function actionButtonClass({
  variant = "secondary",
  size = "md",
  fullWidth,
  className,
}: {
  variant?: ActionVariant;
  size?: "sm" | "md";
  fullWidth?: boolean;
  className?: string;
} = {}) {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-[transform,box-shadow,background-color,filter] duration-[var(--dur-standard)] ease-[var(--ease-standard)] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    size === "md" ? "min-h-11 px-4 text-sm" : "min-h-9 px-3 text-[0.8125rem]",
    variant === "primary" &&
      "bg-brand text-brand-contrast shadow-action hover:scale-[1.02] hover:brightness-110 active:scale-100",
    variant === "secondary" &&
      "border-line-strong bg-paper text-ink hover:border-brand hover:text-brand-text border",
    variant === "ghost" &&
      "text-ink-soft hover:bg-paper-raised hover:text-brand-text",
    variant === "danger" &&
      "border-danger text-danger-text hover:bg-danger-bg bg-paper border",
    variant === "whatsapp" &&
      "bg-green-600 text-white hover:scale-[1.02] hover:brightness-110 active:scale-100",
    fullWidth && "w-full",
    className,
  );
}

type ActionButtonProps = {
  variant?: ActionVariant;
  size?: "sm" | "md";
  fullWidth?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
};

/**
 * Bouton d'action avec icône : lien (`href`) ou bouton de formulaire.
 * Principal = bleu plein avec halo doux ; secondaire = blanc bordé.
 */
export function ActionButton(
  props: ActionButtonProps &
    (
      | ({
          href: string;
          /** Lien classique (<a>) : téléchargement de fichier, autre site. */
          plain?: boolean;
          download?: boolean;
          newTab?: boolean;
        } & { type?: never; disabled?: never })
      | ({ href?: undefined } & Pick<
          ButtonHTMLAttributes<HTMLButtonElement>,
          "type" | "disabled" | "name" | "value" | "form" | "formAction"
        >)
    ),
) {
  const { variant, size, fullWidth, icon, children, className } = props;
  const classes = actionButtonClass({ variant, size, fullWidth, className });
  const content = (
    <>
      {icon ? <span className="shrink-0 [&>svg]:size-5">{icon}</span> : null}
      {children}
    </>
  );
  if (props.href !== undefined) {
    if (props.plain || props.download || props.newTab) {
      return (
        <a
          href={props.href}
          className={classes}
          download={props.download || undefined}
          target={props.newTab ? "_blank" : undefined}
          rel={props.newTab ? "noopener noreferrer" : undefined}
        >
          {content}
        </a>
      );
    }
    return (
      <Link href={props.href} className={classes}>
        {content}
      </Link>
    );
  }
  return (
    <button
      type={props.type ?? "button"}
      disabled={props.disabled}
      name={props.name}
      value={props.value}
      form={props.form}
      formAction={props.formAction}
      className={classes}
    >
      {content}
    </button>
  );
}

export function AdminHeader({
  title,
  subtitle,
  actions,
  back,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Lien « retour » au-dessus du titre (pages de détail). */
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 sm:mb-8">
      {back ? (
        <Link
          href={back.href}
          className="text-ink-faint hover:text-brand-text mb-2 inline-flex min-h-9 items-center gap-1 text-sm transition-colors"
        >
          <IconFleche size={16} className="rotate-180" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-ink text-[1.75rem] leading-tight sm:text-[2.25rem]">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-ink-soft mt-1 text-sm">{subtitle}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  viewAll,
  className,
  children,
}: {
  title?: string;
  subtitle?: ReactNode;
  /** Éléments à droite de l'en-tête (boutons, filtres). */
  actions?: ReactNode;
  /** Lien « Voir tout » à droite de l'en-tête. */
  viewAll?: { href: string; label?: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "border-line bg-paper shadow-card min-w-0 rounded-2xl border p-4 sm:p-6",
        className,
      )}
    >
      {title ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-3 gap-y-2 sm:mb-5">
          <div className="min-w-0">
            <h2 className="text-ink text-[1.0625rem] leading-tight font-semibold">
              {title}
            </h2>
            {subtitle ? (
              <p className="text-ink-soft mt-0.5 text-[0.8125rem]">
                {subtitle}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            {viewAll ? (
              <Link
                href={viewAll.href}
                className="text-brand-text hover:bg-brand-50 -mr-2 inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-[0.8125rem] font-medium"
              >
                {viewAll.label ?? "Voir tout"}
                <IconFleche size={16} />
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
      {children}
    </section>
  );
}

/**
 * Montant en F CFA pour un grand chiffre : le nombre en gros, l'unité en
 * petit à côté (elle passe à la ligne, jamais le nombre).
 */
export function Money({ amount }: { amount: number }) {
  return (
    <>
      <span className="whitespace-nowrap">
        {amount.toLocaleString("fr-FR")}
      </span>{" "}
      <span className="font-body text-ink-soft text-[0.5em] font-medium whitespace-nowrap">
        F CFA
      </span>
    </>
  );
}

type TileTone = "default" | "tint" | "alert" | "success";

const TREND_STYLE = {
  up: "text-success-text",
  down: "text-danger-text",
  flat: "text-ink-faint",
} as const;

/**
 * Tuile de chiffre : pastille d'icône, libellé, grand chiffre, indication ou
 * tendance. Cliquable avec `href`. `alert` = à traiter (bordure orange),
 * `tint` = fond bleu pâle (comme les tuiles de solde de SasPay).
 */
export function StatTile({
  label,
  value,
  hint,
  icon,
  trend,
  tone = "default",
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  trend?: { text: string; direction: keyof typeof TREND_STYLE };
  tone?: TileTone;
  href?: string;
}) {
  const body = (
    <div
      className={cn(
        "h-full min-w-0 rounded-xl border p-4 transition-colors duration-[var(--dur-standard)]",
        tone === "default" && "border-line bg-paper shadow-card",
        tone === "tint" && "bg-brand-50 border-transparent",
        tone === "alert" && "border-warning bg-warning-bg",
        tone === "success" && "bg-success-bg border-transparent",
        href && "group-hover:border-brand group-focus-visible:border-brand",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className={cn(
            "text-[0.8125rem] leading-snug font-medium",
            tone === "alert" ? "text-warning-text" : "text-ink-soft",
          )}
        >
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full",
              tone === "alert"
                ? "bg-paper text-warning-text"
                : "bg-paper text-brand-text",
              tone === "default" && "bg-brand-50",
            )}
            aria-hidden
          >
            <span className="[&>svg]:size-5">{icon}</span>
          </span>
        ) : null}
      </div>
      <p className="font-display text-ink tabular mt-2 text-[1.5rem] leading-tight [overflow-wrap:anywhere] break-words sm:text-[1.75rem]">
        {value}
      </p>
      {trend || hint ? (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.8125rem]">
          {trend ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 font-medium",
                TREND_STYLE[trend.direction],
              )}
            >
              <IconTendance
                size={14}
                className={
                  trend.direction === "down"
                    ? "rotate-90"
                    : trend.direction === "flat"
                      ? "rotate-45"
                      : undefined
                }
              />
              {trend.text}
            </span>
          ) : null}
          {hint ? <span className="text-ink-faint">{hint}</span> : null}
        </p>
      ) : null}
    </div>
  );
  return href ? (
    <Link
      href={href}
      className="group block h-full rounded-xl outline-offset-2 focus-visible:outline-2"
    >
      {body}
    </Link>
  ) : (
    body
  );
}

/** Ancien nom des tuiles de chiffre (pages d'administration existantes). */
export function Kpi({
  label,
  value,
  hint,
  tone = "default",
  href,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "warning";
  href?: string;
  icon?: ReactNode;
}) {
  return (
    <StatTile
      label={label}
      value={value}
      hint={hint}
      icon={icon}
      tone={tone === "warning" ? "alert" : "default"}
      href={href}
    />
  );
}

/**
 * Grille deux colonnes (contenu principal + colonne latérale) : une seule
 * colonne sur mobile. `minmax(0, …)` empêche un contenu large (barre de
 * période, tableau) d'élargir la colonne au-delà de l'écran.
 */
export function SplitGrid({
  children,
  ratio = "main",
  className,
}: {
  children: ReactNode;
  /** `main` : colonne principale 1,5 fois plus large ; `even` : deux moitiés. */
  ratio?: "main" | "even";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(0,1fr)] items-start gap-6",
        ratio === "main"
          ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
          : "lg:grid-cols-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

/* ============================ Listes « récentes » ============================ */

export type RowTone = "success" | "neutral" | "warning" | "danger" | "brand";

const ROW_TONE: Record<RowTone, string> = {
  success: "bg-success-bg text-success-text",
  neutral: "bg-paper-raised text-ink-soft",
  warning: "bg-warning-bg text-warning-text",
  danger: "bg-danger-bg text-danger-text",
  brand: "bg-brand-50 text-brand-text",
};

/** Conteneur des `ListRow` : liste sémantique, filets entre les lignes. */
export function ListRows({
  children,
  label,
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <ul aria-label={label} className="divide-line -my-1 divide-y">
      {children}
    </ul>
  );
}

/**
 * Ligne de liste : rond d'icône, titre (lien étendu à toute la ligne),
 * méta, montant, pastille d'état et, dessous, une action en ligne (Valider…).
 */
export function ListRow({
  icon,
  tone = "neutral",
  title,
  href,
  meta,
  amount,
  status,
  action,
}: {
  icon?: ReactNode;
  tone?: RowTone;
  title: ReactNode;
  href?: string;
  meta?: ReactNode;
  amount?: ReactNode;
  status?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li className="hover:bg-paper-raised/70 relative -mx-2 rounded-lg px-2 py-3 transition-colors">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            ROW_TONE[tone],
          )}
          aria-hidden
        >
          <span className="[&>svg]:size-5">{icon ?? <IconPlus />}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-ink truncate text-sm font-semibold">
            {href ? (
              <Link
                href={href}
                className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:shadow-[var(--focus-halo)]"
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </p>
          {meta ? (
            <p className="text-ink-faint truncate text-xs">{meta}</p>
          ) : null}
        </div>
        {amount || status ? (
          <div className="flex shrink-0 flex-col items-end gap-1">
            {amount ? (
              <span className="text-ink tabular text-sm font-semibold">
                {amount}
              </span>
            ) : null}
            {status}
          </div>
        ) : null}
      </div>
      {action ? (
        <div className="relative z-10 mt-2 pl-[3.25rem]">{action}</div>
      ) : null}
    </li>
  );
}

/** Pastille d'état des paiements et commandes (Réussi / En attente / Échoué…). */
export type ChipStatus = "success" | "pending" | "failed" | "refunded" | "info";

const CHIP: Record<
  ChipStatus,
  {
    label: string;
    variant: "success" | "warning" | "danger" | "neutral" | "outline";
  }
> = {
  success: { label: "Réussi", variant: "success" },
  pending: { label: "En attente", variant: "warning" },
  failed: { label: "Échoué", variant: "danger" },
  refunded: { label: "Remboursé", variant: "outline" },
  info: { label: "Info", variant: "neutral" },
};

export function StatusChip({
  status,
  label,
}: {
  status: ChipStatus;
  label?: string;
}) {
  const { label: defaultLabel, variant } = CHIP[status];
  return (
    <Badge variant={variant}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label ?? defaultLabel}
    </Badge>
  );
}

/** État vide utile : une icône, une phrase, un bouton. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  compact,
}: {
  icon: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        compact ? "px-2 py-6" : "px-4 py-10",
      )}
    >
      <span
        className="bg-brand-50 text-brand-text flex size-12 items-center justify-center rounded-full"
        aria-hidden
      >
        <span className="[&>svg]:size-6">{icon}</span>
      </span>
      <p className="text-ink mt-3 text-sm font-semibold">{title}</p>
      {description ? (
        <p className="text-ink-soft mt-1 max-w-xs text-[0.8125rem]">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/** Choix de période / de vue en liens (pas de JavaScript) : pilule active pleine. */
export function SegmentedLinks({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; active: boolean }[];
}) {
  return (
    <nav
      aria-label={label}
      className="bg-paper-raised inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "inline-flex min-h-9 items-center rounded-full px-3.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors",
            item.active
              ? "bg-brand text-brand-contrast"
              : "text-ink-soft hover:text-brand-text",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export type Column<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  /** Colonne alignée à droite (montants). */
  right?: boolean;
  /** Masquée dans les cartes mobiles. */
  hideOnMobile?: boolean;
};

/** Tableau (≥ 768 px) / cartes empilées (mobile) : jamais de défilement horizontal. */
export function ResponsiveTable<T>({
  columns,
  rows,
  rowKey,
  empty = "Aucun résultat.",
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty?: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="border-line bg-paper rounded-2xl border">
        <EmptyState
          icon={<IconRecherche />}
          title={empty}
          description="Essayez de retirer un filtre ou de chercher autrement."
        />
      </div>
    );
  }
  return (
    <>
      <div className="border-line bg-paper shadow-card hidden overflow-x-auto rounded-2xl border md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-paper-raised text-ink-faint text-xs tracking-wide uppercase">
            <tr>
              {columns.map((column, index) => (
                <th
                  key={`${index}-${column.header}`}
                  scope="col"
                  className={cn(
                    "px-4 py-3 font-semibold",
                    column.right && "text-right",
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-paper-raised/60">
                {columns.map((column, index) => (
                  <td
                    key={`${index}-${column.header}`}
                    className={cn(
                      "px-4 py-3 align-middle",
                      column.right && "text-right",
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            className="border-line bg-paper shadow-card rounded-2xl border p-4"
          >
            <dl className="space-y-1.5 text-sm">
              {columns
                .map((column, index) => ({ column, index }))
                .filter(({ column }) => !column.hideOnMobile)
                .map(({ column, index }) => (
                  <div
                    key={`${index}-${column.header}`}
                    className="flex justify-between gap-3"
                  >
                    <dt className="text-ink-faint shrink-0">{column.header}</dt>
                    <dd className="text-ink min-w-0 text-right font-medium [overflow-wrap:anywhere] break-words">
                      {column.cell(row)}
                    </dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Pagination par adresse (?page=2), en conservant les autres filtres. */
export function Pager({
  page,
  pageCount,
  basePath,
  params,
  total,
}: {
  page: number;
  pageCount: number;
  basePath: string;
  params: Record<string, string | undefined>;
  total?: number;
}) {
  if (pageCount <= 1) {
    return total !== undefined ? (
      <p className="text-ink-faint mt-4 text-xs">
        {total} résultat{total > 1 ? "s" : ""}
      </p>
    ) : null;
  }
  const hrefFor = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) query.set(key, value);
    }
    if (target > 1) query.set("page", String(target));
    const text = query.toString();
    return text ? `${basePath}?${text}` : basePath;
  };
  const link =
    "border-line text-ink-soft hover:border-brand hover:text-brand-text rounded-md border px-3 py-1.5 text-sm";
  return (
    <nav
      aria-label="Pagination"
      className="mt-5 flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-ink-faint text-xs">
        Page {page} sur {pageCount}
        {total !== undefined ? ` · ${total} résultats` : ""}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className={link} rel="prev">
            ← Précédent
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link href={hrefFor(page + 1)} className={link} rel="next">
            Suivant →
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

export function StatusBadge({
  label,
  variant,
}: {
  label: string;
  variant: "neutral" | "success" | "warning" | "danger";
}) {
  return <Badge variant={variant}>{label}</Badge>;
}

export function RowLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="text-brand-text font-semibold underline-offset-4 hover:underline"
    >
      {children}
    </Link>
  );
}

/** Formulaire de filtres (GET) : champs en ligne, bouton « Filtrer ». */
export function FilterBar({
  children,
  action,
  resetHref,
}: {
  children: ReactNode;
  action: string;
  resetHref?: string;
}) {
  return (
    <form
      method="get"
      action={action}
      className="border-line bg-paper shadow-card mb-5 flex flex-wrap items-end gap-3 rounded-2xl border p-4"
    >
      {children}
      <button
        type="submit"
        className={actionButtonClass({ variant: "primary", className: "px-5" })}
      >
        Filtrer
      </button>
      {resetHref ? (
        <Link
          href={resetHref}
          className="text-ink-soft hover:text-brand-text flex min-h-11 items-center px-2 text-sm underline underline-offset-4"
        >
          Réinitialiser
        </Link>
      ) : null}
    </form>
  );
}

export const fieldClass =
  "border-line-strong bg-paper text-ink focus:border-brand min-h-11 w-full rounded-md border px-3 text-sm focus:outline-none focus:shadow-[var(--focus-halo)]";

export function FilterField({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "text-ink-soft flex min-w-36 flex-col gap-1 text-xs font-medium",
        className,
      )}
    >
      {label}
      {children}
    </label>
  );
}

/** Définition en deux colonnes (fiches de détail). */
export function Facts({
  items,
}: {
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-ink-faint text-xs tracking-wide uppercase">
            {item.label}
          </dt>
          <dd className="text-ink mt-0.5 break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export const ADMIN_PAGE_SIZE = 25;

/** Page demandée (≥ 1) à partir du paramètre d'adresse. */
export function pageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function pageCountFor(total: number, size = ADMIN_PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / size));
}

/** Valeur de paramètre d'adresse sous forme de texte simple. */
export function paramText(
  value: string | string[] | undefined,
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const text = raw?.trim();
  return text ? text : undefined;
}
