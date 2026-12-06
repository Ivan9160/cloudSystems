import "dotenv/config";
import bcrypt from "bcrypt";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const databaseUrl = process.env.DATABASE_URL;
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;

if (!databaseUrl || !email || !password) {
  throw new Error("DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD must be configured");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

try {
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email: email.toLowerCase() },
    update: { passwordHash, role: "ADMIN" },
    create: { email: email.toLowerCase(), passwordHash, role: "ADMIN" }
  });
  process.stdout.write(`Administrator ready: ${email.toLowerCase()}\n`);
} finally {
  await prisma.$disconnect();
}
