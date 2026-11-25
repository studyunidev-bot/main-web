import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import dotenv from "dotenv";
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

async function hashStudentPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const result = await scrypt(password, salt, 64);
  return `${salt}:${result.toString("hex")}`;
}

dotenv.config({ path: ".env.local", override: false });
dotenv.config({ path: ".env", override: false });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required.");

const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function resetWebb() {
  console.log("Starting Webb data cleanup...");

  const keptUsername = "webb_closeout_student";
  const keptEmail = "webb-closeout-student@example.invalid";
  const easyPassword = "TestPassword1234!";

  // 1. Delete transactional / activity data in dependency order
  const delRequestEvents = await prisma.webbStudentRequestEvent.deleteMany({});
  console.log(`Deleted ${delRequestEvents.count} student request events.`);

  const delRefunds = await prisma.webbRefundDecision.deleteMany({});
  console.log(`Deleted ${delRefunds.count} refund decisions.`);

  const delRequests = await prisma.webbStudentRequest.deleteMany({});
  console.log(`Deleted ${delRequests.count} student requests.`);

  const delResults = await prisma.webbExamResult.deleteMany({});
  console.log(`Deleted ${delResults.count} exam results.`);

  const delTickets = await prisma.webbTicket.deleteMany({});
  console.log(`Deleted ${delTickets.count} tickets.`);

  const delRevocations = await prisma.webbPurchaseRevocation.deleteMany({});
  console.log(`Deleted ${delRevocations.count} purchase revocations.`);

  const delAttempts = await prisma.webbAttempt.deleteMany({});
  console.log(`Deleted ${delAttempts.count} attempts.`);

  const delPurchases = await prisma.webbPurchase.deleteMany({});
  console.log(`Deleted ${delPurchases.count} purchases (entitlements).`);

  const delOrderBundles = await prisma.webbOrderBundle.deleteMany({});
  console.log(`Deleted ${delOrderBundles.count} order bundles.`);

  const delOrderItems = await prisma.webbOrderItem.deleteMany({});
  console.log(`Deleted ${delOrderItems.count} order items.`);

  const delOrders = await prisma.webbOrder.deleteMany({});
  console.log(`Deleted ${delOrders.count} orders.`);

  const delSessionRevocations = await prisma.webbAdminSessionRevocation.deleteMany({});
  console.log(`Deleted ${delSessionRevocations.count} admin session revocations.`);

  const delAuditLogs = await prisma.webbAuditLog.deleteMany({});
  console.log(`Deleted ${delAuditLogs.count} audit logs.`);

  // 2. Clean up student accounts: keep only the test account
  const keptAccount = await prisma.webbStudentAccount.findFirst({
    where: { username: keptUsername },
  });

  const keptStudentId = keptAccount?.studentId;

  // Delete all student accounts except kept
  const delAccounts = await prisma.webbStudentAccount.deleteMany({
    where: { username: { not: keptUsername } },
  });
  console.log(`Deleted ${delAccounts.count} test student accounts.`);

  // Delete all student profiles except kept
  const delProfiles = await prisma.webbStudentProfile.deleteMany({
    where: keptStudentId ? { id: { not: keptStudentId } } : {},
  });
  console.log(`Deleted ${delProfiles.count} test student profiles.`);

  // Ensure test student account exists and set a known password
  const newPasswordHash = await hashStudentPassword(easyPassword);

  if (keptAccount && keptStudentId) {
    await prisma.webbStudentAccount.update({
      where: { id: keptAccount.id },
      data: {
        passwordHash: newPasswordHash,
        isActive: true,
      },
    });
    console.log(`Updated test student account "${keptUsername}" with easy password "${easyPassword}".`);
  } else {
    // Create fresh test student account
    const profile = await prisma.webbStudentProfile.create({
      data: {
        username: keptUsername,
        firstName: "ทดสอบ",
        lastName: "นักเรียน",
        phone: "0812345678",
        school: "โรงเรียนเตรียมทดสอบ",
        province: "กรุงเทพมหานคร",
        educationLevel: "มัธยมศึกษาปีที่ 6",
      },
    });
    await prisma.webbStudentAccount.create({
      data: {
        studentId: profile.id,
        username: keptUsername,
        emailNormalized: keptEmail,
        passwordHash: newPasswordHash,
        isActive: true,
      },
    });
    console.log(`Created fresh test student account "${keptUsername}" with password "${easyPassword}".`);
  }

  // 3. Check remaining Webb data summary
  const summary = {
    webbOrders: await prisma.webbOrder.count(),
    webbPurchases: await prisma.webbPurchase.count(),
    webbAttempts: await prisma.webbAttempt.count(),
    webbExamResults: await prisma.webbExamResults ? await prisma.webbExamResults.count() : await prisma.webbExamResult.count(),
    webbTickets: await prisma.webbTicket.count(),
    webbStudentRequests: await prisma.webbStudentRequest.count(),
    webbAuditLogs: await prisma.webbAuditLog.count(),
    webbStudentAccounts: await prisma.webbStudentAccount.count(),
    webbAdminMemberships: await prisma.webbAdminMembership.count(),
    catalogProducts: await prisma.webbProduct.count(),
    catalogExamSets: await prisma.webbExamSet.count(),
  };

  console.log("Cleanup completed successfully! Remaining counts:", summary);
}

resetWebb()
  .catch((err) => {
    console.error("Reset failed:", err);
    process.exit(1);
  })
  .finally(() => pool.end());
