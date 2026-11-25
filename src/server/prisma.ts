import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

const state = globalThis as typeof globalThis & { studyunithPrisma?: PrismaClient };

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  const pool = new Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX ?? 10),
    idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT ?? 30_000),
  });
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

// Keep imports safe for builds and only connect when a handler uses the client.
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = state.studyunithPrisma ??= createClient();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
