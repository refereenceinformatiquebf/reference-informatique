/**
 * Rejoue les migrations « Clients WhatsApp » puis « Stock et commission » À L'INTÉRIEUR d'une
 * transaction de test (Postgres sait annuler du DDL). Tant qu'une migration n'est pas appliquée en
 * production, les scripts de bout en bout testent ainsi le vrai schéma sans rien créer de durable.
 * Une fois appliquée, l'étape correspondante est ignorée (les tables existent déjà).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

type Tx = {
  $executeRawUnsafe: (query: string) => Promise<unknown>;
  $queryRawUnsafe: (query: string) => Promise<unknown>;
};

const STEPS = [
  { table: "whatsapp_clients", migration: "20261210000000_whatsapp_clients" },
  {
    table: "assistant_stock_items",
    migration: "20261210120000_stock_et_commission",
  },
  {
    table: "assistant_absences",
    migration: "20261210180000_disponibilite_assistant",
  },
] as const;

function statementsOf(migration: string): string[] {
  return readFileSync(
    path.join(
      process.cwd(),
      "prisma",
      "migrations",
      migration,
      "migration.sql",
    ),
    "utf8",
  )
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*\n/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

export async function applyWhatsappMigration(
  tx: Tx,
): Promise<"appliquée dans la transaction" | "déjà en base"> {
  let applied = false;
  for (const step of STEPS) {
    const found = (await tx.$queryRawUnsafe(
      `select count(*)::int as n from information_schema.tables where table_name = '${step.table}'`,
    )) as { n: number }[];
    if (found[0].n > 0) continue;
    for (const statement of statementsOf(step.migration))
      await tx.$executeRawUnsafe(statement);
    applied = true;
  }
  return applied ? "appliquée dans la transaction" : "déjà en base";
}
