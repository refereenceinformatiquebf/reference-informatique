import "server-only";
import { getStockCounts } from "./server";
import { lowStockKinds, type StockKind } from "./rules";

/**
 * Types dont le stock est bas ou vide, pour la cloche et le menu. TOLÉRANT : si la table du stock
 * n'existe pas encore (code déployé avant la migration) ou si la lecture échoue, on ne signale rien
 * plutôt que de casser tout l'espace (voir PROMPTS-ASSISTANT-PRO.md, D23).
 */
export async function getLowStock(): Promise<
  { kind: StockKind; available: number; empty: boolean }[]
> {
  try {
    return lowStockKinds(await getStockCounts());
  } catch (error) {
    console.error(
      "[stock] alerte de stock indisponible :",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}
