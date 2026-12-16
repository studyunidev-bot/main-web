import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { gatpatApiError, requireGatpatPrincipal } from "@/server/gatpat/access";

const models = ["student", "enrollment", "score", "examLocation"] as const;
type ImportModel = typeof models[number];
type Snapshot = Prisma.JsonObject & { id: string };

type RowFilter = { where: { id: string; siteId: string } };
type JournalDelegate = {
  findFirst(args: RowFilter): Promise<unknown>;
  deleteMany(args: RowFilter): Promise<unknown>;
  updateMany(args: RowFilter & { data: Prisma.JsonObject }): Promise<unknown>;
};

function journalDelegate(tx: Prisma.TransactionClient, model: ImportModel): JournalDelegate {
  // Each whitelisted model uses the same scoped row selector.
  return tx[model] as unknown as JournalDelegate;
}

function snapshot(value: Prisma.JsonValue): Snapshot {
  if (!value || typeof value !== "object" || Array.isArray(value) || typeof value.id !== "string") {
    throw new Error("Import journal is missing its record ID");
  }
  return { ...value, id: value.id };
}

function bulkSnapshots(value: Prisma.JsonValue): Snapshot[] {
  if (value === null) return [];
  if (!Array.isArray(value)) throw new Error("Invalid bulk import journal");
  return value.map(snapshot);
}

function journalModel(name: string): ImportModel {
  const model = models.find((item) => item === name);
  if (!model) throw new Error(`Unsupported rollback model: ${name}`);
  return model;
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const principal = await requireGatpatPrincipal(["ADMIN", "SUPERADMIN"]);
    const { id } = await context.params;
    const file = await gatpatPrisma.importFile.findFirst({ where: { id, siteId: principal.siteId }, select: { id: true, rolledBackAt: true } });
    if (!file) return NextResponse.json({ message: "ไม่พบประวัติการนำเข้า" }, { status: 404 });
    if (file.rolledBackAt) return NextResponse.json({ message: "รายการนี้ย้อนกลับแล้ว" }, { status: 409 });
    const rows = await gatpatPrisma.importMutation.findMany({ where: { siteId: principal.siteId, importFileId: id }, orderBy: { sequence: "desc" } });
    if (!rows.length) return NextResponse.json({ message: "ไม่มี change journal จึงย้อนกลับอย่างปลอดภัยไม่ได้" }, { status: 409 });

    const claimed = await gatpatPrisma.$transaction(async (tx) => {
      const claim = await tx.importFile.updateMany({
        where: { id, siteId: principal.siteId, rolledBackAt: null },
        data: { rolledBackAt: new Date(), rolledBackById: principal.userId },
      });
      if (!claim.count) return false;

      const latest = new Map<string, { model: ImportModel; snapshot: Snapshot }>();
      for (const row of [...rows].reverse()) {
        const model = journalModel(row.modelName);
        const snapshots = row.action === "BULK_UPDATE" ? bulkSnapshots(row.afterData) : row.recordId ? [{ ...(row.afterData as Prisma.JsonObject ?? {}), id: row.recordId }] : [];
        for (const snapshot of snapshots) latest.set(`${model}:${snapshot.id}`, { model, snapshot });
      }
      for (const [key, value] of latest) {
        const current = await journalDelegate(tx, value.model).findFirst({ where: { id: value.snapshot.id, siteId: principal.siteId } });
        if (!current || !isDeepStrictEqual(JSON.parse(JSON.stringify(current)), value.snapshot)) {
          throw new Error(`IMPORT_ROLLBACK_CONFLICT:${key}`);
        }
      }
      for (const row of rows) {
        const model = journalModel(row.modelName);
        const delegate = journalDelegate(tx, model);
        if (row.action === "CREATE") {
          if (row.recordId) await delegate.deleteMany({ where: { id: row.recordId, siteId: principal.siteId } });
        } else if (row.action === "UPDATE" && row.recordId && row.beforeData) {
          const { id: _id, siteId: _site, createdAt: _created, updatedAt: _updated, ...data } = snapshot(row.beforeData);
          await delegate.updateMany({ where: { id: row.recordId, siteId: principal.siteId }, data });
        } else if (row.action === "BULK_UPDATE") {
          for (const before of bulkSnapshots(row.beforeData).reverse()) {
            const { id: recordId, siteId: _site, createdAt: _created, updatedAt: _updated, ...data } = before;
            await delegate.updateMany({ where: { id: recordId, siteId: principal.siteId }, data });
          }
        }
      }
      return true;
    }, { maxWait: 10_000, timeout: 120_000, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!claimed) return NextResponse.json({ message: "รายการนี้ย้อนกลับแล้ว" }, { status: 409 });
    return NextResponse.json({ success: true });
  } catch (error) {
    if ((error instanceof Error && error.message.startsWith("IMPORT_ROLLBACK_CONFLICT:"))
      || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034")) {
      return NextResponse.json({ message: "ข้อมูลบางรายการถูกแก้ไขหลัง import จึงยกเลิกการย้อนกลับเพื่อป้องกันการทับข้อมูลปัจจุบัน" }, { status: 409 });
    }
    return gatpatApiError(error);
  }
}
