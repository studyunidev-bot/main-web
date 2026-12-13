import { randomUUID } from "node:crypto";
import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { webbPrisma } from "@/server/webb/prisma";
import { hasWebbSameOrigin } from "@/server/webb/request-security";
import { examSetTimeWarningSettingKey, isExamTimeWarningThresholdValid, resolveExamTimeWarningMinutes } from "@/server/webb/exam-duration-contract";
import { selectPrimarySetOffer } from "@/server/webb/primary-set-offer";
import { ExamDurationSettingsError, examFamilyRelations, projectAdminExamSetTiming, readPaidDurationSettings } from "@/server/webb/tgat-exam-settings";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;

  try {
    const examSet = await webbPrisma.webbExamSet.findUnique({
      where: { id: examSetId },
      include: {
        ...examFamilyRelations,
        parts: { orderBy: { position: "asc" } },
        offers: { include: { offer: { include: { product: { select: { isTrial: true } } } } } },
        _count: {
          select: {
            parts: true,
            versions: true,
            purchases: true,
            orderItems: true,
          },
        },
      },
    });
    if (!examSet) return Response.json({ ok: false, error: "ไม่พบชุดสอบ" }, { status: 404 });
    const [warningSetting, durationSettings] = await Promise.all([
      webbPrisma.webbSystemSetting.findUnique({
        where: { settingKey: examSetTimeWarningSettingKey(examSetId) }, select: { value: true },
      }),
      readPaidDurationSettings(webbPrisma, [examSet]),
    ]);
    const { family, subject, offers, ...data } = examSet;
    return Response.json({ ok: true, data: {
      ...data,
      offers: offers.map((binding) => ({ ...binding, offer: { ...binding.offer, product: undefined } })),
      ...projectAdminExamSetTiming({ ...data, family, subject, offers }, durationSettings),
      warningMinutes: resolveExamTimeWarningMinutes(warningSetting?.value),
    } });
  } catch {
    return Response.json({ ok: false, error: "ไม่สามารถอ่านข้อมูลชุดสอบได้" }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;

  const body = (await request.json().catch(() => null)) as {
    name?: unknown; isActive?: unknown; durationMinutes?: unknown; warningMinutes?: unknown;
    package?: { offerId?: unknown; name?: unknown; price?: unknown; payPrice?: unknown };
  } | null;
  if (!body) return Response.json({ ok: false, error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });

  const name = typeof body.name === "string" ? body.name.trim() : undefined;
  if (name !== undefined && (!name || name.length > 120)) {
    return Response.json({ ok: false, error: "ชื่อชุดสอบต้องมี 1–120 ตัวอักษร" }, { status: 400 });
  }

  const isActive = typeof body.isActive === "boolean" ? body.isActive : undefined;
  const durationMinutes = body.durationMinutes;
  if (durationMinutes !== undefined && (!Number.isInteger(durationMinutes) || Number(durationMinutes) < 1 || Number(durationMinutes) > 1440)) {
    return Response.json({ ok: false, error: "เวลาสอบรวมต้องเป็นจำนวนเต็ม 1–1440 นาที" }, { status: 400 });
  }
  const warningMinutes = body.warningMinutes;
  if (warningMinutes !== undefined && (!Number.isInteger(warningMinutes) || Number(warningMinutes) < 0 || Number(warningMinutes) > 1440)) {
    return Response.json({ ok: false, error: "เวลาแจ้งเตือนต้องเป็นจำนวนเต็ม 0–1440 นาที" }, { status: 400 });
  }
  const packageInput = body.package;
  if (packageInput && (
    (packageInput.offerId !== null && (typeof packageInput.offerId !== "string" || !packageInput.offerId)) ||
    typeof packageInput.name !== "string" || !packageInput.name.trim() || packageInput.name.trim().length > 120 ||
    typeof packageInput.price !== "number" || !Number.isFinite(packageInput.price) || packageInput.price < 0 ||
    typeof packageInput.payPrice !== "number" || !Number.isFinite(packageInput.payPrice) || packageInput.payPrice < 0
  )) return Response.json({ ok: false, error: "ข้อมูลแพ็กเกจรวมไม่ถูกต้อง" }, { status: 400 });

  const publishAccess = durationMinutes !== undefined || warningMinutes !== undefined
    ? await authorizeWebbAdmin("exam.publish")
    : null;

  try {
    const updated = await webbPrisma.$transaction(
      async (tx) => {
        const existing = await tx.webbExamSet.findUnique({
          where: { id: examSetId },
          include: {
            ...examFamilyRelations,
            offers: { select: {
              versionBindingStatus: true,
              examVersion: { select: { status: true } },
              offer: { select: {
                status: true,
                product: { select: { isTrial: true, isActive: true, isPublished: true, isOnSale: true } },
              } },
            } },
          },
        });
        if (!existing) throw new Error("WEBB_EXAM_SET_NOT_FOUND");
        const wouldExposeTgatSale = isActive === true && !existing.isActive && existing.family?.code.toUpperCase() === "TGAT" &&
          existing.offers.some(({ offer, examVersion, versionBindingStatus }) =>
            offer.status === "ACTIVE" && versionBindingStatus === "KNOWN" && examVersion?.status === "PUBLISHED" &&
            !offer.product.isTrial && offer.product.isActive && offer.product.isPublished && offer.product.isOnSale);
        if (wouldExposeTgatSale) throw new Error("WEBB_TGAT_SET_REQUIRES_SALE_ACTION");
        const [warningSetting, durationSettings] = await Promise.all([
          tx.webbSystemSetting.findUnique({
            where: { settingKey: examSetTimeWarningSettingKey(examSetId) }, select: { value: true },
          }),
          readPaidDurationSettings(tx, [existing]),
        ]);
        const setTiming = projectAdminExamSetTiming(existing, durationSettings);
        const durationManaged = setTiming.usesTgatDuration || Boolean(setTiming.durationSource);
        const currentWarningMinutes = resolveExamTimeWarningMinutes(warningSetting?.value);
        if (durationManaged && durationMinutes !== undefined &&
          durationMinutes !== setTiming.durationMinutes && durationMinutes !== existing.durationMinutes) {
          const timingMessage = setTiming.usesTgatDuration
            ? "กรุณาแก้เวลาสอบรวมที่คลังข้อสอบ > TGAT > แก้ไขข้อมูลหน้าบ้าน"
            : setTiming.durationSource === "ALEVEL"
              ? "กรุณาแก้เวลาสอบที่คลังข้อสอบ > A-Level > แก้ไขข้อมูลหน้าบ้าน"
              : "กรุณาแก้เวลาสอบที่คลังข้อสอบ > จัดการวิชาย่อย > แก้ไขวิชา";
          throw new ExamDurationSettingsError(409, timingMessage);
        }
        const nextDuration = durationManaged
          ? setTiming.durationMinutes
          : (durationMinutes as number | undefined) ?? existing.durationMinutes;
        if (warningMinutes !== undefined && !isExamTimeWarningThresholdValid(Number(warningMinutes), nextDuration ?? 1_440)) {
          throw new ExamDurationSettingsError(400, "เวลาแจ้งเตือนต้องไม่เกินเวลาสอบรวม");
        }
        const durationChanged = !durationManaged && nextDuration !== existing.durationMinutes;
        const warningChanged = warningMinutes !== undefined && currentWarningMinutes !== warningMinutes;
        if ((durationChanged || warningChanged) && !publishAccess?.ok) {
          throw new ExamDurationSettingsError(publishAccess?.status ?? 403, publishAccess?.error ?? "ไม่มีสิทธิ์แก้ไขเวลาสอบ");
        }

        if (packageInput) {
          const [parts, bindings] = await Promise.all([
            tx.webbExamPart.findMany({ where: { examSetId }, orderBy: { position: "asc" }, select: { id: true, code: true } }),
            tx.webbOfferSet.findMany({
              where: { examSetId, offer: { status: { not: "RETIRED" } } },
              include: { offer: { select: {
                requiredParts: true,
                status: true,
                product: { select: { isTrial: true } },
                _count: { select: { examSets: true } },
              } } },
            }),
          ]);
          const primary = selectPrimarySetOffer(bindings.filter((binding) => !binding.offer.product.isTrial).map((binding) => ({
            offerId: binding.offerId,
            setCount: binding.offer._count.examSets,
            status: binding.offer.status,
            requiredParts: binding.offer.requiredParts,
            boundToVersion: binding.versionBindingStatus === "KNOWN" && !!binding.examVersionId,
          })), parts);
          const packageData = {
            name: (packageInput.name as string).trim(),
            price: packageInput.price as number,
            payPrice: packageInput.payPrice as number,
          };
          if (primary.state === "selected" && primary.offerId === packageInput.offerId) {
            await tx.webbOffer.update({ where: { id: primary.offerId }, data: packageData });
          } else if (primary.state === "missing" && packageInput.offerId === null &&
            !bindings.some((binding) => binding.offer.product.isTrial)) {
            const code = randomUUID();
            const product = await tx.webbProduct.create({ data: { code: `exam-${code}`, name: packageData.name } });
            await tx.webbOffer.create({
              data: {
                ...packageData,
                code: `package-${code}`,
                productId: product.id,
                status: "ACTIVE",
                requiredParts: parts.map((part) => part.id),
                examSets: { create: { examSetId } },
              },
            });
          } else {
            throw new Error("WEBB_EXAM_SET_PRIMARY_OFFER_CHANGED");
          }
        }

        if (name !== undefined && name !== existing.name) {
          const parent = existing.familyId ? { familyId: existing.familyId } : { subjectId: existing.subjectId! };
          const duplicate = await tx.webbExamSet.findFirst({
            where: {
              ...parent,
              name: { equals: name, mode: "insensitive" },
              NOT: { id: examSetId },
            },
            select: { id: true },
          });
          if (duplicate) throw new Error("WEBB_EXAM_SET_NAME_EXISTS");
        }

        const saved = await tx.webbExamSet.update({
          where: { id: examSetId },
          data: {
            ...(name !== undefined ? { name } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
            ...(durationChanged ? { durationMinutes: nextDuration } : {}),
          },
        });

        if (warningMinutes !== undefined) {
          const settingKey = examSetTimeWarningSettingKey(examSetId);
          await tx.webbSystemSetting.upsert({
            where: { settingKey },
            create: { settingKey, value: Number(warningMinutes), updatedById: access.userId },
            update: { value: Number(warningMinutes), updatedById: access.userId },
          });
        }

        await tx.webbAuditLog.create({
          data: {
            time: new Date().toISOString(),
            actor: access.userId,
            action: "Updated WebB Exam Set",
            target: examSetId,
          },
        });
        return { ...saved, ...setTiming, durationMinutes: nextDuration, warningMinutes: warningMinutes ?? currentWarningMinutes };
      },
      { isolationLevel: "Serializable" }
    );

    return Response.json({ ok: true, data: updated });
  } catch (error) {
    if (error instanceof ExamDurationSettingsError) return Response.json({ ok: false, error: error.message }, { status: error.status });
    if (error instanceof Error && error.message === "WEBB_TGAT_SET_REQUIRES_SALE_ACTION") {
      return Response.json({ ok: false, error: "กรุณาเปิดขายชุด TGAT จากหน้าภาพรวมชุดสอบ" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบชุดสอบ" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_NAME_EXISTS") {
      return Response.json({ ok: false, error: `ชื่อชุดสอบ "${name}" มีอยู่แล้วในหมวด/วิชานี้` }, { status: 409 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_PRIMARY_OFFER_CHANGED") {
      return Response.json({ ok: false, error: "ระบุแพ็กเกจรวมของชุดนี้ไม่ได้หรือรายการเปลี่ยนแล้ว กรุณาโหลดใหม่และตรวจสอบการผูกชุดสอบ" }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ชื่อหรือรหัสชุดสอบนี้ซ้ำกับรายการอื่นในระบบ" }, { status: 409 });
    }
    const known = error instanceof Error && /ไม่มีสิทธิ์เผยแพร่|ไม่มี Published Version|ตั้งค่าพาร์ทแรก|มี PDF หลายไฟล์|ยังไม่มี PDF|ไม่ครบ/.test(error.message);
    return Response.json({ ok: false, error: known ? error.message : "แก้ไขข้อมูลชุดสอบไม่สำเร็จ กรุณาลองใหม่" }, { status: known ? 422 : 503 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  if (!hasWebbSameOrigin(request)) return Response.json({ ok: false, error: "Invalid request origin" }, { status: 403 });
  const access = await authorizeWebbAdmin("catalog.update");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const { id: examSetId } = await params;

  try {
    await webbPrisma.$transaction(async (tx) => {
      const examSet = await tx.webbExamSet.findUnique({ where: { id: examSetId }, select: { id: true } });
      if (!examSet) throw new Error("WEBB_EXAM_SET_NOT_FOUND");

      const [parts, versions, purchases, orderItems, attempts, results] = await Promise.all([
        tx.webbExamPart.count({ where: { examSetId } }),
        tx.webbExamVersion.count({ where: { examSetId } }),
        tx.webbPurchase.count({ where: { examSetId } }),
        tx.webbOrderItem.count({ where: { examSetId } }),
        tx.webbAttempt.count({ where: { OR: [{ examVersion: { examSetId } }, { purchase: { examSetId } }] } }),
        tx.webbExamResult.count({ where: { attempt: { OR: [{ examVersion: { examSetId } }, { purchase: { examSetId } }] } } }),
      ]);
      if (parts + versions + purchases + orderItems + attempts + results > 0) {
        throw new Error("WEBB_EXAM_SET_HAS_REFERENCES");
      }

      const bindings = await tx.webbOfferSet.findMany({
        where: { examSetId },
        select: {
          offerId: true,
          offer: {
            select: {
              id: true,
              _count: {
                select: {
                  purchases: true,
                  orderItems: true,
                  orderBundles: true,
                },
              },
            },
          },
        },
      });

      const hasOfferSales = bindings.some(
        (b) => (b.offer._count.purchases + b.offer._count.orderItems + b.offer._count.orderBundles) > 0
      );
      if (hasOfferSales) {
        throw new Error("WEBB_EXAM_SET_HAS_REFERENCES");
      }

      // Detach bindings for this set
      await tx.webbOfferSet.deleteMany({ where: { examSetId } });

      // Clean up orphaned empty offers that have no sales and were only bound to this set
      for (const b of bindings) {
        const remainingBindings = await tx.webbOfferSet.count({ where: { offerId: b.offerId } });
        if (remainingBindings === 0) {
          await tx.webbOffer.delete({ where: { id: b.offerId } });
        }
      }

      await tx.webbExamSet.delete({ where: { id: examSetId } });
      await tx.webbAuditLog.create({ data: {
        time: new Date().toISOString(), actor: access.userId,
        action: "Deleted WebB Exam Set", target: examSetId,
      } });
    }, { isolationLevel: "Serializable" });
    return Response.json({ ok: true, data: { id: examSetId } });
  } catch (error) {
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_NOT_FOUND") {
      return Response.json({ ok: false, error: "ไม่พบชุดสอบ" }, { status: 404 });
    }
    if (error instanceof Error && error.message === "WEBB_EXAM_SET_HAS_REFERENCES") {
      return Response.json({
        ok: false,
        error: "ไม่สามารถลบชุดสอบนี้ได้เนื่องจากมีข้อมูลอ้างอิงอยู่ในระบบ (พาร์ทข้อสอบ, แพ็กเกต, เวอร์ชัน, ประวัติคำสั่งซื้อ หรือประวัติการเข้าสอบ) เพื่อความปลอดภัยของข้อมูลแนะนำให้ปิดการใช้งานหรือปิดการขายแทน",
      }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && (error.code === "P2003" || error.code === "P2025" || error.code === "P2034")) {
      return Response.json({ ok: false, error: "ลบชุดสอบไม่ได้ เพราะยังมีข้อมูลอ้างอิงอยู่ กรุณาไปที่คลังข้อสอบ > สินค้าและแพ็กเกตและจัดการ Draft Version ก่อน แล้วกลับมาตรวจชุดสอบอีกครั้ง" }, { status: 409 });
    }
    return Response.json({ ok: false, error: "ลบชุดสอบไม่สำเร็จ กรุณาลองใหม่" }, { status: 503 });
  }
}
