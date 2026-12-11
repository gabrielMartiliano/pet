import "dotenv/config";

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL não foi configurada.");
}

const pool = new Pool({
  connectionString,
});

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter,
});

async function main() {
  const user = await prisma.user.upsert({
    where: { email: 'gabrielmartiliano2@gmail.com' },
    update: {},
  create: {
  nome: "gabriel",
  email: "gabrielmartiliano2@gmail.com",
  password: "$2a$12$Q1Yp.OqPLCz/NyFQZJPLse36ibcvAqa68smR7s2u82Uypj3cftB7.",
  accessRole: "ADMIN",
  funcoes: [],
  updatedAt : "2026-12-09T00:00:00.000Z"
    },
  });
  console.log("Administrador criado!");
}
main().catch(e => { console.error(e); process.exit(1); }).finally(async () => { await prisma.$disconnect(); });