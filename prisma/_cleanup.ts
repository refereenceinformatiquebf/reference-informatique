import "dotenv/config";
import fs from "node:fs";
import { prisma } from "../lib/prisma/client";
import { createClient } from "@supabase/supabase-js";
// Nettoyage des données de test : commandes de l'admin créées depuis audit-start.txt, devis/messages « TEST AUDIT ».
async function main() {
  const since = new Date(
    fs.readFileSync(
      "C:/Users/HP/AppData/Local/Temp/claude/c--reference-informatique/c0448061-7727-4e10-946e-00aa66ee5c46/scratchpad/audit-start.txt",
      "utf8",
    ),
  );
  const admin = await prisma.profile.findFirst({ where: { role: "ADMIN" } });
  const orders = await prisma.order.findMany({
    where: { createdAt: { gte: since }, profileId: admin!.id },
  });
  const key = process.env.SASPAY_SECRET_KEY!;
  for (const o of orders) {
    if (o.status === "PAYE" && o.paymentProvider === "SASPAY") {
      console.log("!! commande SasPay payée, je ne touche pas", o.id);
      continue;
    }
    if (o.providerSessionId) {
      const c = await fetch(
        `https://api.saspay.me/api/v1/checkout-sessions/${o.providerSessionId}/cancel/`,
        { method: "POST", headers: { Authorization: `Bearer ${key}` } },
      );
      console.log("session SasPay annulée -> HTTP", c.status);
    }
    await prisma.payment.deleteMany({ where: { orderId: o.id } });
    await prisma.orderEvent.deleteMany({ where: { orderId: o.id } });
    if (o.productId)
      await prisma.access.deleteMany({
        where: {
          profileId: o.profileId,
          productId: o.productId,
          grantedAt: { gte: since },
        },
      });
    await prisma.order.delete({ where: { id: o.id } });
  }
  const q = await prisma.quoteRequest.deleteMany({
    where: { name: { startsWith: "TEST AUDIT" } },
  });
  const m = await prisma.contactMessage.deleteMany({
    where: { name: { startsWith: "TEST AUDIT" } },
  });
  const t = await prisma.testimonial.deleteMany({
    where: { authorName: { startsWith: "TEST AUDIT" } },
  });
  await prisma.adminAuditLog.deleteMany({
    where: {
      OR: [
        { summary: { contains: "TEST AUDIT" } },
        { adminLabel: { contains: "+audit-" } },
      ],
    },
  });
  await prisma.emailLog.deleteMany({
    where: { toEmail: { contains: "+audit-" } },
  });
  // Produits de test créés depuis l'administration, et leurs affiches.
  const testProducts = await prisma.product.findMany({
    where: { slug: { startsWith: "test-audit-" } },
    select: { id: true },
  });
  if (testProducts.length > 0) {
    const ids = testProducts.map((p) => p.id);
    await prisma.testimonial.deleteMany({ where: { productId: { in: ids } } });
    const extra = await prisma.order.findMany({
      where: { productId: { in: ids } },
      select: { id: true },
    });
    for (const o of extra) {
      await prisma.payment.deleteMany({ where: { orderId: o.id } });
      await prisma.orderEvent.deleteMany({ where: { orderId: o.id } });
      await prisma.order.delete({ where: { id: o.id } });
    }
    await prisma.access.deleteMany({ where: { productId: { in: ids } } });
    await prisma.product.deleteMany({ where: { id: { in: ids } } });
    console.log("produits de test supprimés :", ids.length);
  }
  const storage = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  ).storage.from("medias");
  const listed = await storage.list("produits", { limit: 200 });
  const toRemove = (listed.data ?? [])
    .filter((f) => f.name.startsWith("test-audit-"))
    .map((f) => `produits/${f.name}`);
  if (toRemove.length > 0) {
    await storage.remove(toRemove);
    console.log("affiches de test supprimées :", toRemove.length);
  }
  // Comptes de test (adresses « +audit- ») : accès, commandes, puis compte d'authentification.
  const supa = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
  const testProfiles = await prisma.profile.findMany({
    where: { email: { contains: "+audit-" } },
    select: { id: true },
  });
  for (const tp of testProfiles) {
    const os = await prisma.order.findMany({
      where: { profileId: tp.id },
      select: { id: true, providerSessionId: true, status: true },
    });
    for (const o of os) {
      if (o.providerSessionId && o.status !== "PAYE") {
        const c = await fetch(
          `https://api.saspay.me/api/v1/checkout-sessions/${o.providerSessionId}/cancel/`,
          { method: "POST", headers: { Authorization: `Bearer ${key}` } },
        ).catch(() => null);
        console.log(
          "session SasPay (compte de test) annulée -> HTTP",
          c?.status,
        );
      }
      await prisma.payment.deleteMany({ where: { orderId: o.id } });
      await prisma.orderEvent.deleteMany({ where: { orderId: o.id } });
      await prisma.order.delete({ where: { id: o.id } });
    }
    await prisma.access.deleteMany({ where: { profileId: tp.id } });
    await prisma.progress.deleteMany({ where: { profileId: tp.id } });
    await prisma.quoteRequest.deleteMany({ where: { profileId: tp.id } });
    await supa.auth.admin.deleteUser(tp.id);
  }
  if (testProfiles.length > 0)
    console.log("comptes de test supprimés :", testProfiles.length);
  console.log(
    `supprimés : commandes ${orders.length}, devis ${q.count}, messages ${m.count}, témoignages ${t.count}`,
  );
  console.log(
    "restant : commandes",
    await prisma.order.count(),
    "| accès",
    await prisma.access.count(),
    "| paiements",
    await prisma.payment.count(),
    "| devis",
    await prisma.quoteRequest.count(),
    "| messages",
    await prisma.contactMessage.count(),
  );
}
main().finally(() => prisma.$disconnect());
