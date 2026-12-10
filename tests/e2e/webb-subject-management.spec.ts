import { expectedWebbE2eDatabaseName } from "./support/database-target";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { hash } from "bcryptjs";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { Client } from "pg";

const taxonomy = "/api/webb/admin/taxonomy";
type TaxonomyRow = { id: string; code: string; name: string; visibility: string; subjects?: TaxonomyRow[]; groups?: Array<{ id: string; rootSubjectId?: string }> };

async function login(request: APIRequestContext, origin: string, email: string, password: string) {
  const csrf = await request.get("/api/auth/csrf");
  const response = await request.post("/api/auth/callback/credentials", { form: {
    csrfToken: (await csrf.json()).csrfToken, email, password, callbackUrl: origin, json: "true",
  } });
  expect(response.ok()).toBe(true);
}

test("TPAT, A-Level and NETSAT manage subject identity and removal against the live catalog", async ({ browser, page, request, playwright, baseURL }) => {
  test.setTimeout(100_000);
  const env = parse(readFileSync(".env.e2e.local"));
  const target = new URL(env.DATABASE_URL);
  const origin = new URL(baseURL!).origin;
  expect(new URL(origin).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(target.hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(target.pathname).toBe(`/${expectedWebbE2eDatabaseName()}`);
  expect(target.href).toBe(new URL(parse(readFileSync(".env.local")).DATABASE_URL).href);
  const db = new Client({ connectionString: target.href });
  await db.connect();
  const headers = { origin };
  const key = randomUUID().slice(0, 8);
  const subjectIds: string[] = [];
  const groupIds: string[] = [];
  const setIds: string[] = [];
  const viewerId = randomUUID();
  const viewerRoleId = randomUUID();
  let tpatMainId: string | undefined;
  const [trialProductId, trialOfferId, trialPartId] = Array.from({ length: 3 }, () => randomUUID());

  try {
    const admin = page.request;
    await login(admin, origin, env.WEBB_E2E_ADMIN_USERNAME || env.WEBB_E2E_ADMIN_EMAIL, env.WEBB_E2E_ADMIN_PASSWORD);
    const list = await admin.get(taxonomy);
    expect(list.status()).toBe(200);
    const families: TaxonomyRow[] = (await list.json()).data;
    const patch = (id: string, code: string, name: string) => admin.patch(taxonomy, { headers, data: { entity: "subjectName", id, data: { code, name } } });
    const create = async (entity: "group" | "subject", data: Record<string, unknown>) => {
      const response = await admin.post(taxonomy, { headers, data: { entity, data } });
      expect(response.status(), await response.text()).toBe(201);
      const row: TaxonomyRow = (await response.json()).data;
      (entity === "group" ? groupIds : subjectIds).push(row.id);
      return row;
    };
    const openManagement = async (name: string, currentPage = page) => {
      await currentPage.goto("/webb/admin/exam-catalog");
      const cover = currentPage.getByRole("img", { name: `รูปปก ${name}`, exact: true });
      await expect(cover).toBeVisible();
      await cover.click();
      const dialog = currentPage.getByRole("dialog", { name: /^คลังข้อสอบ/ });
      await dialog.getByRole("button", { name: /^(จัดการ|แก้ชื่อ)วิชาย่อย$/ }).click();
      const management = dialog.getByRole("region", { name: /^(จัดการ|แก้ชื่อ)วิชาย่อย$/ });
      await management.getByPlaceholder("ค้นหาชื่อหรือรหัสวิชา").fill(key);
      return { dialog, management };
    };

    for (const familyCode of ["TPAT", "ALEVEL", "NETSAT"]) {
      const family = families.find((row) => row.code.toUpperCase().replaceAll("-", "") === familyCode)!;
      expect(family).toBeTruthy();
      const code = `QA-${key}-${familyCode}`;
      const group = familyCode === "TPAT" ? await create("group", { familyId: family.id, code, name: code, visibility: "DRAFT" }) : null;
      const subject = await create("subject", { familyId: family.id, subjectGroupId: group?.id, code, name: `${code} linked`, visibility: "DRAFT" });
      if (familyCode === "TPAT") tpatMainId = subject.id;
      const response = await admin.post("/api/webb/admin/exam-sets", { headers, data: { subjectId: subject.id, name: `${code} set` } });
      expect(response.status(), await response.text()).toBe(201);
      const setId = (await response.json()).data.id;
      setIds.push(setId);
      const trialOfferings = async () => {
        const result = await request.get("/api/webb/exam/trial/catalog");
        expect(result.status()).toBe(200);
        return (await result.json()).data as { setId: string }[];
      };
      if (familyCode === "ALEVEL") {
        await db.query('insert into webb_products(id,code,name,"isPublished","isTrial","updatedAt") values ($1,$2,$2,true,true,now())', [trialProductId, code]);
        await db.query('insert into webb_exam_parts(id,"examSetId",code,title,position,"updatedAt") values ($1,$2,$3,$3,1,now())', [trialPartId, setId, code]);
        await db.query('insert into webb_offers(id,"productId",code,name,price,status,"requiredParts","updatedAt") values ($1,$2,$3,$3,0,\'ACTIVE\',$4,now())',
          [trialOfferId, trialProductId, code, JSON.stringify([trialPartId])]);
        await db.query('insert into webb_offer_sets("offerId","examSetId") values ($1,$2)', [trialOfferId, setId]);
        expect(await trialOfferings()).toContainEqual(expect.objectContaining({ setId }));
      }

      const linkedPath = `${taxonomy}?${new URLSearchParams({ familyId: family.id, subjectId: subject.id })}`;
      const { dialog, management } = await openManagement(family.name);
      const search = management.getByPlaceholder("ค้นหาชื่อหรือรหัสวิชา");
      if (familyCode === "ALEVEL") {
        await search.fill("");
        await management.getByRole("button", { name: "ไปหน้า 2", exact: true }).click();
        await expect(management.getByRole("button", { name: "ไปหน้า 2", exact: true })).toHaveAttribute("aria-current", "page");
      }
      const add = management.getByRole("button", { name: "เพิ่มวิชาย่อย", exact: true });
      await expect(add).toBeVisible();
      await add.click();
      const codeInput = management.getByRole("textbox", { name: "รหัสวิชา", exact: true });
      const nameInput = management.getByRole("textbox", { name: "ชื่อวิชาย่อย", exact: true });
      const save = management.getByRole("button", { name: "บันทึกวิชาย่อย", exact: true });
      await expect(save).toBeDisabled();
      await nameInput.fill(`${code} empty`);
      const submitted = () => page.waitForResponse((res) => new URL(res.url()).pathname === taxonomy && res.request().method() === "POST");
      if (familyCode === "ALEVEL") {
        await codeInput.fill(code.toLowerCase());
        const duplicate = submitted();
        await save.click();
        expect((await duplicate).status()).toBe(409);
        await expect(management.getByRole("alert")).toContainText("รหัสวิชานี้ซ้ำ");
      }
      await codeInput.fill(`${code}-EMPTY`);
      const creation = submitted();
      await save.click();
      const created = await creation;
      expect(created.status()).toBe(201);
      const empty: TaxonomyRow = (await created.json()).data;
      subjectIds.push(empty.id);
      expect(empty.visibility).toBe("DRAFT");
      await expect(save).toHaveCount(0);
      await expect(search).toHaveValue("");
      await expect(management.getByRole("button", { name: "ไปหน้า 1", exact: true })).toHaveAttribute("aria-current", "page");
      await expect(management.getByText("เพิ่มวิชาย่อยเป็น Draft แล้ว", { exact: true })).toHaveCount(0);
      await expect(management.getByRole("row").filter({ hasText: subject.name })).toBeVisible();
      await expect(dialog.getByText(empty.name, { exact: true })).toHaveCount(2);
      expect((await db.query('select "familyId", visibility from webb_subjects where id = $1', [empty.id])).rows)
        .toEqual([{ familyId: family.id, visibility: "DRAFT" }]);

      await openManagement(family.name);
      await expect(management.getByRole("row").filter({ hasText: empty.name })).toBeVisible();
      const deletablePath = `${taxonomy}?${new URLSearchParams({ familyId: family.id, subjectId: empty.id })}`;
      const linked = management.getByRole("row").filter({ hasText: subject.name });
      await linked.getByRole("button", { name: new RegExp(`^แก้(ไข|ชื่อ) ${subject.name}$`) }).click();
      const newCode = `${code}-NEW`;
      const newName = `${code} renamed`;
      await expect(codeInput).toBeVisible();
      await codeInput.fill(newCode);
      await management.getByRole("textbox", { name: "ชื่อวิชาย่อย" }).fill(newName);
      await management.getByRole("button", { name: "บันทึกวิชาย่อย" }).click();
      const renamed = management.getByRole("row").filter({ hasText: newName });
      await expect(renamed.getByRole("cell", { name: newCode, exact: true })).toBeVisible();
      await expect(dialog.getByText(newName, { exact: true })).toHaveCount(2);
      expect((await db.query('select "subjectId" from webb_exam_sets where id = $1', [setId])).rows).toEqual([{ subjectId: subject.id }]);
      expect((await patch(subject.id, empty.code.toLowerCase(), newName)).status()).toBe(409);
      expect((await patch(subject.id, "invalid code!", newName)).status()).toBe(400);
      expect((await admin.delete(linkedPath, { headers })).status()).toBe(409);

      if (group) {
        const home = await admin.get("/api/webb/home-catalog?family=TPAT&includeTutors=0");
        expect(home.status()).toBe(200);
        const updated = (await home.json()).data[0].subjects.find((row: TaxonomyRow) => row.id === subject.id);
        expect(updated).toMatchObject({ code: newCode, group: { id: group.id, rootSubjectId: subject.id } });
      }

      const emptyRow = management.getByRole("row").filter({ hasText: empty.name });
      await emptyRow.getByRole("button", { name: `ลบ ${empty.name}` }).click();
      let confirmation = page.getByRole("dialog", { name: "ลบวิชาย่อยนี้หรือไม่?" });
      await confirmation.getByRole("button", { name: "ยกเลิก", exact: true }).click();
      await expect(emptyRow).toBeVisible();
      await emptyRow.getByRole("button", { name: `ลบ ${empty.name}` }).click();
      const deletion = page.waitForResponse((res) => res.url().endsWith(deletablePath) && res.request().method() === "DELETE");
      await confirmation.getByRole("button", { name: "ลบวิชา", exact: true }).click();
      expect((await deletion).status()).toBe(200);
      await expect(emptyRow).toHaveCount(0);
      expect((await admin.delete(deletablePath, { headers })).status()).toBe(200);
      expect((await db.query('select id from webb_subjects where id = $1', [empty.id])).rowCount).toBe(0);
      expect((await db.query('select id from webb_audit_logs where target = $1 and action = $2', [empty.id, "Deleted WebB exam subject"])).rowCount).toBe(1);

      await renamed.getByRole("button", { name: `ซ่อน ${newName}` }).click();
      confirmation = page.getByRole("dialog", { name: "ซ่อนวิชาย่อยนี้หรือไม่?" });
      await confirmation.getByRole("button", { name: "ซ่อนวิชา", exact: true }).click();
      await expect(renamed).toContainText("ซ่อนแล้ว");
      await expect(dialog.getByText(newName, { exact: true })).toHaveCount(1);
      const reloaded = await openManagement(family.name);
      const hidden = reloaded.management.getByRole("row").filter({ hasText: newName });
      await expect(hidden).toContainText("ซ่อนแล้ว");
      const current = await admin.get(`/api/webb/home-catalog?family=${familyCode}&includeTutors=0`);
      expect(current.status()).toBe(200);
      expect((await current.json()).data[0].subjects).not.toContainEqual(expect.objectContaining({ id: subject.id }));
      if (familyCode === "ALEVEL") expect(await trialOfferings()).not.toContainEqual(expect.objectContaining({ setId }));
      await hidden.getByRole("button", { name: `คืน ${newName} เป็น Draft` }).click();
      await expect(reloaded.dialog.getByText(newName, { exact: true })).toHaveCount(2);
      expect((await db.query('select code, visibility from webb_subjects where id = $1', [subject.id])).rows).toEqual([{ code: newCode, visibility: "DRAFT" }]);

      if (familyCode === "ALEVEL") {
        expect(await trialOfferings()).toContainEqual(expect.objectContaining({ setId }));
        expect((await request.delete(linkedPath, { headers })).status()).toBe(401);
        expect((await admin.delete(linkedPath, { headers: { origin: "https://example.invalid" } })).status()).toBe(403);
        const viewerEmail = `${viewerId}@example.invalid`;
        const viewerPassword = randomUUID();
        await db.query('insert into "User" (id,email,password) values ($1,$2,$3)', [viewerId, viewerEmail, await hash(viewerPassword, 10)]);
        await db.query('insert into webb_admin_roles (id,key,name,permissions,"updatedAt") values ($1,$2,$3,$4,now())',
          [viewerRoleId, `catalog-read-${key}`, "Catalog read only", { exams: { view: true } }]);
        await db.query('insert into webb_admin_memberships (id,"userId","roleId","updatedAt") values ($1,$2,$3,now())',
          [randomUUID(), viewerId, viewerRoleId]);
        const viewer = await playwright.request.newContext({ baseURL });
        try {
          await login(viewer, origin, viewerEmail, viewerPassword);
          expect((await viewer.get(taxonomy)).status()).toBe(200);
          expect((await viewer.post(taxonomy, { headers, data: { entity: "subject", data: { familyId: family.id, code: `${code}-FORBIDDEN`, name: "Forbidden", visibility: "DRAFT" } } })).status()).toBe(403);
          expect((await viewer.delete(linkedPath, { headers })).status()).toBe(403);
          expect((await viewer.patch(taxonomy, { headers, data: { entity: "subjectVisibility", id: subject.id, data: { visibility: "HIDDEN" } } })).status()).toBe(403);
          await db.query('update webb_admin_roles set permissions = $2 where id = $1', [viewerRoleId, { exams: { view: true, add: true } }]);
          const addOnly = await browser.newContext({ baseURL, storageState: await viewer.storageState() });
          try {
            const { management: addOnlyManagement } = await openManagement(family.name, await addOnly.newPage());
            await expect(addOnlyManagement.getByRole("button", { name: "เพิ่มวิชาย่อย", exact: true })).toBeVisible();
            await expect(addOnlyManagement.getByRole("button", { name: /^(แก้ไข|ลบ|ซ่อน) / })).toHaveCount(0);
          } finally { await addOnly.close(); }
          await db.query('update webb_admin_roles set permissions = $2 where id = $1', [viewerRoleId, { exams: { view: true, edit: true } }]);
          expect(tpatMainId).toBeTruthy();
          expect((await viewer.patch(taxonomy, { headers, data: { entity: "subjectName", id: tpatMainId, data: { durationMinutes: 65 } } })).status()).toBe(403);
        } finally { await viewer.dispose(); }
      }
    }
  } finally {
    try {
      await db.query('delete from webb_offer_sets where "offerId" = $1', [trialOfferId]);
      await db.query('delete from webb_offers where id = $1', [trialOfferId]);
      await db.query('delete from webb_products where id = $1', [trialProductId]);
      await db.query('delete from webb_exam_parts where id = $1', [trialPartId]);
      await db.query('delete from webb_exam_sets where id = any($1)', [setIds]);
      await db.query('delete from webb_system_settings where "settingKey" = any($1)', [groupIds.map((id) => `exam-subject-group-root:v1:${id}`)]);
      await db.query('delete from webb_subjects where id = any($1)', [subjectIds]);
      await db.query('delete from webb_subject_groups where id = any($1)', [groupIds]);
      await db.query('delete from webb_audit_logs where target = any($1)', [[...subjectIds, ...groupIds, ...setIds]]);
      await db.query('delete from webb_admin_memberships where "userId" = $1', [viewerId]);
      await db.query('delete from webb_admin_roles where id = $1', [viewerRoleId]);
      await db.query('delete from "User" where id = $1', [viewerId]);
    } finally { await db.end(); }
  }
});
