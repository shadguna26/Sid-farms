import { PrismaClient } from "@prisma/client";
import { resetAndSeedDatabase } from "../src/lib/seed-service";

const prisma = new PrismaClient();

async function main() {
  console.log("Resetting DairyFlow demo database...");
  const res = await resetAndSeedDatabase(prisma);
  console.log(`Seed complete: ${res.orderLines} order lines reconciled (scenarios A–L).`);
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
