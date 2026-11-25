import { randomBytes, scryptSync } from "node:crypto";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

dotenv.config({ path: ".env.local", override: false });
dotenv.config({ path: ".env", override: false });

const connectionString = process.env.DATABASE_URL;
const password = process.env.WEBB_DEV_ADMIN_PASSWORD;
if (!connectionString) throw new Error("DATABASE_URL is required.");
if (!password || password.length < 12) throw new Error("WEBB_DEV_ADMIN_PASSWORD (12+ characters) is required.");

const databaseUrl = new URL(connectionString);
const allowedHosts = new Set(["localhost", "127.0.0.1", "::1"]);
if (!allowedHosts.has(databaseUrl.hostname) || databaseUrl.pathname !== "/studyunith_gatpat_a_next") {
  throw new Error("Refusing to provision outside the verified loopback development database.");
}

const email = "demo-web-b@studyunith.local";
const salt = randomBytes(16).toString("hex");
const passwordHash = `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
const superAdminPermissions = Object.fromEntries(
  ["overview", "exams", "students", "finance", "results"].map((resource) => [
    resource,
    { view: true, add: true, edit: true, approve: true },
  ]),
);
const pool = new Pool({ connectionString, max: 2 });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

try {
  await prisma.$transaction(async (tx) => {
    if (await tx.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new Error("The shared identity already exists; no changes were made.");
    }
    if (await tx.webbAdminMembership.count({ where: { isActive: true, role: { isActive: true } } })) {
      throw new Error("WebB admin membership is already initialized; no new permission was granted.");
    }

    const existingRole = await tx.webbAdminRole.findUnique({
      where: { key: "super-admin" },
      select: { id: true, isActive: true, permissions: true },
    });
    if (existingRole && !existingRole.isActive) {
      throw new Error("The existing WebB Super Admin role is inactive; no changes were made.");
    }
    const role = existingRole ?? await tx.webbAdminRole.create({
      data: { key: "super-admin", name: "Super Admin", permissions: superAdminPermissions, isActive: true },
      select: { id: true },
    });

    const user = await tx.user.create({
      data: { email, password: passwordHash, fullName: "WebB Development Admin", role: "USER", isActive: true },
      select: { id: true },
    });
    await tx.webbAdminMembership.create({ data: { userId: user.id, roleId: role.id, isActive: true } });
  }, { isolationLevel: "Serializable" });
  process.stdout.write(JSON.stringify({ created: true, database: databaseUrl.pathname.slice(1), identityRole: "USER", webBRole: "Super Admin", changedTables: ["User", "webb_admin_roles", "webb_admin_memberships"], webASiteMembershipCreated: false }) + "\n");
} finally {
  await prisma.$disconnect();
  await pool.end();
}
