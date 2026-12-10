"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { audit } from "@/lib/admin/audit";
import { done, fail, type ActionResult } from "@/lib/admin/action";
import { importStock, restockItem, withdrawItem } from "@/lib/stock/server";
import { isStockId, parseImportText } from "@/lib/stock/rules";

/** Résultat d'un import : quantités et premiers éléments refusés (jamais de valeur reconnue en clair). */
export type ImportState =
  | {
      ok: boolean;
      message: string;
      added?: number;
      ignored?: number;
      invalid?: { raw: string; reason: string }[];
    }
  | undefined;

function refresh() {
  revalidatePath("/admin/licences-assistant");
  revalidatePath("/assistant", "layout");
}

/**
 * Ajoute des licences et des codes au stock (texte collé, une valeur par ligne). Réservé à
 * l'administrateur ; journalisé. Une valeur déjà connue est ignorée, jamais écrasée.
 */
export async function importStockAction(
  _state: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const admin = await requireAdmin();
  const text = String(formData.get("values") ?? "");
  const lot =
    String(formData.get("lot") ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || null;
  if (text.length > 200_000)
    return { ok: false, message: "Ce texte est trop long." };

  const report = parseImportText(text);
  if (report.items.length === 0) {
    return {
      ok: false,
      message:
        report.invalid.length > 0
          ? "Aucune valeur reconnue."
          : "Collez au moins une valeur.",
      invalid: report.invalid.slice(0, 8),
    };
  }
  const result = await importStock(report.items, lot);
  await audit(
    admin,
    "stock.import",
    "assistant_stock",
    null,
    `${result.added} valeur(s) ajoutée(s)${lot ? ` (${lot})` : ""}, ${result.ignored} déjà connue(s)`,
  );
  refresh();
  return {
    ok: true,
    message: `${result.added} valeur${result.added > 1 ? "s" : ""} ajoutée${result.added > 1 ? "s" : ""}${result.ignored > 0 ? `, ${result.ignored} déjà présente${result.ignored > 1 ? "s" : ""} (ignorée${result.ignored > 1 ? "s" : ""})` : ""}${report.invalid.length > 0 ? `, ${report.invalid.length} refusée${report.invalid.length > 1 ? "s" : ""}` : ""}.`,
    added: result.added,
    ignored: result.ignored,
    invalid: report.invalid.slice(0, 8),
  };
}

/** Remet une valeur envoyée ou retirée en stock (avec motif). */
export async function restockItemAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get("itemId") ?? "");
  if (!isStockId(id)) return fail("Valeur introuvable.");
  const result = await restockItem(
    { id: admin.id, email: admin.email, name: admin.name, role: "ADMIN" },
    id,
    String(formData.get("reason") ?? ""),
  );
  if (!result.ok) return fail(result.message);
  await audit(
    admin,
    "stock.restock",
    "assistant_stock",
    id,
    "Valeur remise en stock",
  );
  refresh();
  return done("Valeur remise en stock.");
}

/** Retire une valeur défectueuse du stock (avec motif). */
export async function withdrawItemAction(
  _state: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get("itemId") ?? "");
  if (!isStockId(id)) return fail("Valeur introuvable.");
  const result = await withdrawItem(
    { id: admin.id, email: admin.email, name: admin.name, role: "ADMIN" },
    id,
    String(formData.get("reason") ?? ""),
  );
  if (!result.ok) return fail(result.message);
  await audit(
    admin,
    "stock.withdraw",
    "assistant_stock",
    id,
    "Valeur retirée du stock",
  );
  refresh();
  return done("Valeur retirée du stock.");
}
