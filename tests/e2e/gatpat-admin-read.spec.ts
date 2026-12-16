import { expect, test } from "@playwright/test";

test("GAT/PAT admin can sign in from a filtered student link and reload it", async ({ page, baseURL }) => {
  test.skip(!process.env.GATPATA_E2E_ADMIN_EMAIL || !process.env.GATPATA_E2E_ADMIN_PASSWORD, "Requires a GAT/PAT staff account in the local UAT copy");
  expect(new URL(baseURL!).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);

  const emptyQuery = `ทดสอบ & qa-no-such-student-${Date.now()}`;
  const url = `/gatpat/admin/students?${new URLSearchParams({ q: emptyQuery })}`;
  await page.goto(url);
  await expect(page.getByRole("heading", { name: "เข้าสู่ระบบหลังบ้าน" })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("callbackUrl")).toBe(url);
  await page.getByLabel("อีเมล", { exact: true }).fill(process.env.GATPATA_E2E_ADMIN_EMAIL!);
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(process.env.GATPATA_E2E_ADMIN_PASSWORD!);

  for (const navigate of [() => page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click(), () => page.reload()]) {
    const search = page.waitForResponse((r) => {
      const target = new URL(r.url());
      return target.pathname === "/api/gatpat/admin/students" && target.searchParams.get("q") === emptyQuery;
    });
    await navigate();
    const students = await search;
    expect(students.status()).toBe(200);
    expect((await students.json()).items).toEqual([]);
    await expect(page).toHaveURL(new URL(url, baseURL).href);
    await expect(page.getByRole("heading", { name: "จัดการนักเรียน" })).toBeVisible();
    await expect(page.getByPlaceholder("ค้นหาเลขบัตร ชื่อ โรงเรียน อีเมล หรือโทรศัพท์")).toHaveValue(emptyQuery);
    await expect(page.getByText("ไม่พบข้อมูลตามเงื่อนไข", { exact: true })).toBeVisible();
  }

  const dashboard = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/gatpat/admin/dashboard");
  await page.goto("/gatpat/admin/dashboard");
  const response = await dashboard;
  expect(response.status()).toBe(200);
  const { currentAcademicYear } = await response.json();
  expect(currentAcademicYear).toEqual(expect.any(Number));
  await expect(page.getByText(`ภาพรวมปีการศึกษา ${currentAcademicYear}`, { exact: true })).toBeVisible();
});
