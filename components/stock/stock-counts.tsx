import { StatTile } from "@/components/admin/ui";
import { IconCle } from "@/components/icons";
import {
  KIND_LABELS,
  LOW_STOCK_THRESHOLD,
  STOCK_KINDS,
  type StockCounts,
} from "@/lib/stock/rules";

/** Trois tuiles : ce qui reste de chaque type, avec l'alerte quand le stock est bas ou vide. */
export function StockCountsTiles({ counts }: { counts: StockCounts }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {STOCK_KINDS.map((kind) => {
        const c = counts[kind];
        const never = c.total === 0;
        return (
          <StatTile
            key={kind}
            tone={
              never
                ? "default"
                : c.empty
                  ? "alert"
                  : c.low
                    ? "alert"
                    : "default"
            }
            label={KIND_LABELS[kind].label}
            value={`${c.available} disponible${c.available > 1 ? "s" : ""}`}
            icon={<IconCle size={18} />}
            hint={
              never
                ? "Aucun stock importé"
                : c.empty
                  ? "Épuisé : prévenez le propriétaire"
                  : c.low
                    ? `Stock bas (${LOW_STOCK_THRESHOLD} ou moins) · ${c.sent} envoyée${c.sent > 1 ? "s" : ""}`
                    : `${c.sent} envoyée${c.sent > 1 ? "s" : ""} sur ${c.total}`
            }
          />
        );
      })}
    </div>
  );
}
