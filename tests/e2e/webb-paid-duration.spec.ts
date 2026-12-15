import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { Client } from "pg";

test("paid timing and subject question counts persist and show in the public catalog", async ({ page, request, baseURL }) => {
  test.setTimeout(80_000);
  const env = parse(readFileSync(".env.e2e.local"));
  const isolatedDatabase = process.env.WEBB_E2E_DATABASE_NAME;
  const target = new URL(isolatedDatabase ? process.env.DATABASE_URL! : env.DATABASE_URL);
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(target.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(target.pathname).toBe(`/${isolatedDatabase ?? "studyunith_webb_closeout_20261104"}`);
  if (isolatedDatabase) expect(isolatedDatabase).toMatch(/(^|[_-])(test|e2e|closeout)([_-]|$)/i);
  else expect(target.href).toBe(new URL(parse(readFileSync(".env.local")).DATABASE_URL).href);
  const db = new Client({ connectionString: target.href });
  await db.connect();
  const key = randomUUID().slice(0, 8);
  const subjects: string[] = [];
  const groups: string[] = [];
  const sets: string[] = [];
  const settingKeys: string[] = [];
  const endpoint = "/api/webb/admin/exam-duration";
  const headers = { origin };

  try {
    const admin = page.request;
    const csrf = await admin.get("/api/auth/csrf");
    const login = await admin.post("/api/auth/callback/credentials", { form: {
      csrfToken: (await csrf.json()).csrfToken, email: env.WEBB_E2E_ADMIN_USERNAME || env.WEBB_E2E_ADMIN_EMAIL,
      password: env.WEBB_E2E_ADMIN_PASSWORD, callbackUrl: origin, json: "true",
    } });
    expect(login.ok()).toBe(true);
    const taxonomy = await admin.get("/api/webb/admin/taxonomy");
    expect(taxonomy.status()).toBe(200);
    const families = (await taxonomy.json()).data as { id: string; code: string; name: string }[];
    const create = async (entity: "group" | "subject", data: Record<string, unknown>) => {
      const response = await admin.post("/api/webb/admin/taxonomy", { headers, data: { entity, data } });
      expect(response.status(), await response.text()).toBe(201);
      const row = (await response.json()).data;
      (entity === "group" ? groups : subjects).push(row.id);
      return row.id as string;
    };
    const createSet = async (subjectId: string, name: string) => {
      const response = await admin.post("/api/webb/admin/exam-sets", { headers, data: { subjectId, name, durationMinutes: 55 } });
      expect(response.status(), await response.text()).toBe(201);
      const id = (await response.json()).data.id;
      sets.push(id);
      return id as string;
    };
    const openFamilyEditor = async (name: string) => {
      await page.goto("/webb/admin/exam-catalog");
      await page.getByRole("img", { name: `รูปปก ${name}`, exact: true }).click();
      const dialog = page.getByRole("dialog", { name: /^คลังข้อสอบ/ });
      await expect(dialog.getByRole("button", { name: "ตั้งค่าเวลาสอบ", exact: true })).toHaveCount(0);
      const settings = page.waitForResponse((response) => new URL(response.url()).pathname.startsWith("/api/webb/catalog/family-display/"));
      await dialog.getByRole("button", { name: `แก้ไขหน้าบ้าน ${name}`, exact: true }).click();
      expect((await settings).status()).toBe(200);
      return page.getByRole("dialog", { name: /^แก้ไขข้อมูลหน้าบ้าน/ });
    };
    const openSubjectManagement = async (name: string, search: string) => {
      await page.goto("/webb/admin/exam-catalog");
      await page.getByRole("img", { name: `รูปปก ${name}`, exact: true }).click();
      const dialog = page.getByRole("dialog", { name: /^คลังข้อสอบ/ });
      await dialog.getByRole("button", { name: "จัดการวิชาย่อย", exact: true }).click();
      const management = dialog.getByRole("region", { name: "จัดการวิชาย่อย" });
      await management.getByPlaceholder("ค้นหาชื่อหรือรหัสวิชา").fill(search);
      return management;
    };
    const publicFamily = async (code: string) => {
      const response = await request.get(`/api/webb/home-catalog?family=${code}&includeTutors=0&imageUrls=1`);
      expect(response.status()).toBe(200);
      return (await response.json()).data[0];
    };

    const alevel = families.find((family) => family.code === "ALEVEL")!;
    const aSettings = await openFamilyEditor(alevel.name);
    const alevelKey = "catalog.alevel.duration";
    const readAlevelSetting = async () => (await db.query('select value, "updatedById", "updatedAt" from webb_system_settings where "settingKey" = $1', [alevelKey])).rows[0];
    const current = await readAlevelSetting();
    const aMinutes = current?.value ?? 90;
    const aLevelTimeField = aSettings.getByRole("spinbutton", { name: "เวลาสอบต่อวิชา (นาที)", exact: true });
    const countField = aSettings.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true });
    await expect(aLevelTimeField).toHaveValue(String(aMinutes));
    await expect(countField).toBeVisible();
    await expect(aSettings.getByRole("combobox")).toHaveCount(0);
    const originalCount = await countField.inputValue();
    const nextMinutes = aMinutes === 1440 ? 1439 : aMinutes + 1;
    let written: Awaited<ReturnType<typeof readAlevelSetting>>;
    try {
      await aLevelTimeField.fill(String(nextMinutes));
      const save = page.waitForResponse((entry) => new URL(entry.url()).pathname === "/api/webb/admin/taxonomy" && entry.request().method() === "PATCH");
      await aSettings.getByRole("button", { name: "บันทึกข้อมูล", exact: true }).click();
      const response = await save;
      expect(response.status(), await response.text()).toBe(200);
      written = await readAlevelSetting();
      expect(written?.value).toBe(nextMinutes);
      const reopened = await openFamilyEditor(alevel.name);
      await expect(reopened.getByRole("spinbutton", { name: "เวลาสอบต่อวิชา (นาที)", exact: true })).toHaveValue(String(nextMinutes));
      await expect(reopened.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true })).toHaveValue(originalCount);
      const family = await publicFamily("ALEVEL");
      expect(family.durationMinutes).toBe(nextMinutes);
      expect(family.subjects.map((subject: { durationMinutes: number }) => subject.durationMinutes)).toEqual(expect.arrayContaining([nextMinutes]));
      expect(family.subjects.every((subject: { durationMinutes: number }) => subject.durationMinutes === nextMinutes)).toBe(true);
    } finally {
      if (written?.value === nextMinutes) {
        if (current) {
          await db.query('update webb_system_settings set value = $3, "updatedById" = $4, "updatedAt" = $5 where "settingKey" = $1 and "updatedAt" = $2',
            [alevelKey, written.updatedAt, JSON.stringify(current.value), current.updatedById, current.updatedAt]);
        } else {
          await db.query('delete from webb_system_settings where "settingKey" = $1 and "updatedAt" = $2', [alevelKey, written.updatedAt]);
        }
      }
    }
    await page.goto("/webb/a-level");
    await expect(page.locator(".wb-tutor-panel header")).toContainText(` · ${aMinutes} นาที`);

    for (const [code, minutes] of [["TPAT", 77], ["NETSAT", 63]] as const) {
      const family = families.find((row) => row.code === code)!;
      const fixture = `DURATION-${key}-${code}`;
      const groupId = code === "TPAT" ? await create("group", { familyId: family.id, code: fixture, name: fixture, visibility: "DRAFT" }) : undefined;
      const main = await create("subject", { familyId: family.id, subjectGroupId: groupId, code: fixture, name: fixture, visibility: "DRAFT" });
      const sibling = await create("subject", { familyId: family.id, subjectGroupId: groupId, code: `${fixture}-B`, name: `${fixture}-B`, visibility: "DRAFT" });
      settingKeys.push(`exam-duration-subject:${main}`, `exam-duration-subject:${sibling}`);
      settingKeys.push(`catalog.subject.${main}.display-question-count`, `catalog.subject.${sibling}.display-question-count`);
      const questionCount = code === "TPAT" ? 48 : 36;
      const siblingCount = 24;
      const legacyMinutes = 95;
      const siblingMinutes = 64;
      if (groupId) {
        const legacyKey = `exam-duration-group:${groupId}`;
        settingKeys.push(legacyKey);
        const session = await (await admin.get("/api/auth/session")).json();
        await db.query('insert into webb_system_settings (id,"settingKey",value,"updatedById","updatedAt") values ($1,$2,$3,$4,now())',
          [randomUUID(), legacyKey, JSON.stringify(legacyMinutes), session.user.id]);
      }
      const mainSet = await createSet(main, fixture);
      const familyEditor = await openFamilyEditor(family.name);
      await expect(familyEditor.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true })).toBeVisible();
      await expect(familyEditor.getByRole("spinbutton", { name: "เวลาสอบ (นาที)", exact: true })).toHaveCount(0);
      await expect(familyEditor.getByRole("combobox", { name: "วิชาหลัก" })).toHaveCount(0);
      const scope = await openSubjectManagement(family.name, fixture);
      const time = scope.getByRole("spinbutton", { name: "เวลาสอบ (นาที)", exact: true });
      const count = scope.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true });
      if (groupId) {
        await expect(scope.getByRole("button", { name: `ลบ ${fixture}-B`, exact: true })).toBeVisible();
        await scope.getByRole("button", { name: `แก้ไข ${fixture}-B`, exact: true }).click();
        await expect(time).toHaveValue(String(legacyMinutes));
        await time.fill(String(siblingMinutes));
        await count.fill(String(siblingCount));
        await scope.getByRole("button", { name: "บันทึกวิชาย่อย", exact: true }).click();
        await expect(scope.getByText("บันทึกการตั้งค่าวิชาแล้ว", { exact: true })).toBeVisible();
        const afterChild = await publicFamily(code);
        expect(afterChild.subjects).toContainEqual(expect.objectContaining({ id: main, durationMinutes: legacyMinutes }));
        expect(afterChild.subjects).toContainEqual(expect.objectContaining({ id: sibling, durationMinutes: siblingMinutes }));
      }
      const siblingSet = await createSet(sibling, `${fixture}-B`);
      await scope.getByRole("button", { name: `แก้ไข ${fixture}`, exact: true }).click();
      await expect(time).toBeEnabled();
      await expect(count).toHaveValue("");
      await expect(time).toHaveValue(groupId ? String(legacyMinutes) : "");
      const subjectName = scope.getByRole("textbox", { name: "ชื่อวิชาย่อย", exact: true });
      await expect(subjectName).toHaveValue(fixture);
      expect((await time.boundingBox())?.y).toBe((await subjectName.boundingBox())?.y);
      const savedName = code === "NETSAT" ? `${fixture} updated` : fixture;
      if (code === "NETSAT") {
        const duplicate = await admin.patch("/api/webb/admin/taxonomy", { headers, data: {
          entity: "subjectName", id: main, data: { name: savedName, code: `${fixture}-B`, durationMinutes: minutes },
        } });
        expect(duplicate.status()).toBe(409);
        expect((await db.query('select value from webb_system_settings where "settingKey" = $1', [`exam-duration-subject:${main}`])).rows).toEqual([]);
        await subjectName.fill(savedName);
      }
      await time.fill(String(minutes));
      await count.fill(String(questionCount));
      const response = page.waitForResponse((entry) => new URL(entry.url()).pathname === "/api/webb/admin/taxonomy" && entry.request().method() === "PATCH");
      await scope.getByRole("button", { name: "บันทึกวิชาย่อย", exact: true }).click();
      const saved = await response;
      expect(saved.status(), await saved.text()).toBe(200);
      await expect(time).toHaveCount(0);
      const savedPayload = saved.request().postDataJSON();
      const taxonomyPath = "/api/webb/admin/taxonomy";
      expect(savedPayload).toMatchObject({ entity: "subjectName", id: main, data: { durationMinutes: minutes, questionCount } });
      expect((await request.patch(taxonomyPath, { headers, data: savedPayload })).status()).toBe(401);
      expect((await admin.patch(taxonomyPath, { headers: { origin: "https://example.invalid" }, data: savedPayload })).status()).toBe(403);
      const invalidCount = await admin.patch(taxonomyPath, { headers, data: { entity: "subjectName", id: main, data: { questionCount: 1.5 } } });
      expect(invalidCount.status()).toBe(400);
      const reopened = await openSubjectManagement(family.name, fixture);
      await reopened.getByRole("button", { name: `แก้ไข ${savedName}`, exact: true }).click();
      await expect(reopened.getByRole("spinbutton", { name: "เวลาสอบ (นาที)" })).toHaveValue(String(minutes));
      await expect(reopened.getByRole("spinbutton", { name: "จำนวนข้อ", exact: true })).toHaveValue(String(questionCount));
      const reloaded = await admin.get(`${endpoint}?familyId=${family.id}`);
      expect((await reloaded.json()).data).toContainEqual(expect.objectContaining({ subjectId: main, durationMinutes: minutes, questionCount }));
      expect((await db.query('select value from webb_system_settings where "settingKey" = $1', [`catalog.subject.${main}.display-question-count`])).rows).toEqual([{ value: questionCount }]);
      const displayed = await publicFamily(code);
      expect(displayed.subjects).toContainEqual(expect.objectContaining({ id: main, name: savedName, durationMinutes: minutes, questionCount }));
      expect(displayed.subjects).toContainEqual(expect.objectContaining({ id: sibling, questionCount: groupId ? siblingCount : null }));
      expect(displayed.sets).toContainEqual(expect.objectContaining({ id: mainSet, durationMinutes: minutes }));
      expect(displayed.sets).toContainEqual(expect.objectContaining({ id: siblingSet, durationMinutes: groupId ? siblingMinutes : 55 }));
      const payload = { familyId: family.id, subjectId: main, durationMinutes: minutes };
      expect((await request.patch(endpoint, { headers, data: payload })).status()).toBe(401);
      expect((await admin.patch(endpoint, { headers: { origin: "https://example.invalid" }, data: payload })).status()).toBe(403);
      expect((await admin.patch(`/api/webb/admin/exam-sets/${mainSet}`, { headers, data: { durationMinutes: minutes + 1 } })).status()).toBe(409);

      await page.goto("/webb/products");
      const card = page.locator(".wb-pick-subject-catalog").filter({ hasText: family.name });
      await card.getByRole("button", { name: new RegExp(`^${family.name}`) }).click();
      const mainItem = card.locator("article").filter({ hasText: savedName });
      await expect(mainItem.getByText(new RegExp(`${minutes} นาที`))).toBeVisible();
      await expect(mainItem.getByText(new RegExp(`${questionCount} ข้อ`))).toBeVisible();
      if (groupId) {
        await mainItem.getByText("ดูวิชาย่อย", { exact: true }).click();
        await expect(mainItem.getByText(`${fixture}-B · ${siblingMinutes} นาที · ${siblingCount} ข้อ`, { exact: true })).toBeVisible();
      }
    }
  } finally {
    try {
      await db.query('delete from webb_system_settings where "settingKey" = any($1)', [settingKeys]);
      await db.query('delete from webb_exam_sets where id = any($1)', [sets]);
      await db.query('delete from webb_subjects where id = any($1)', [subjects]);
      await db.query('delete from webb_subject_groups where id = any($1)', [groups]);
      await db.query('delete from webb_audit_logs where target = any($1)', [[...sets, ...subjects, ...groups, ...settingKeys]]);
    } finally { await db.end(); }
  }
});
