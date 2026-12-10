/**
 * Rejoue la migration « Clients WhatsApp » À L'INTÉRIEUR d'une transaction de test (Postgres sait
 * annuler du DDL). Tant que la migration n'est pas appliquée en production, les scripts de bout en
 * bout testent ainsi le vrai schéma sans rien créer de durable. Une fois la migration appliquée,
 * l'appel est ignoré (les tables existent déjà).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

type Tx = {
  $executeRawUnsafe: (query: string) => Promise<unknown>;
  $queryRawUnsafe: (query: string) => Promise<unknown>;
};

const statements = readFileSync(
  path.join(
    process.cwd(),
    "prisma",
    "migrations",
    "20261210000000_whatsapp_clients",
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

export async function applyWhatsappMigration(
  tx: Tx,
): Promise<"appliquée dans la transaction" | "déjà en base"> {
  const found = (await tx.$queryRawUnsafe(
    "select count(*)::int as n from information_schema.tables where table_name = 'whatsapp_clients'",
  )) as { n: number }[];
  if (found[0].n > 0) return "déjà en base";
  for (const statement of statements) await tx.$executeRawUnsafe(statement);
  return "appliquée dans la transaction";
}
