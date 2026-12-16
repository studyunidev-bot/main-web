import { expect, test } from "@playwright/test";
import { signInGatpatStaff } from "./support/gatpat-staff";

test("GAT/PAT staff can open the live dashboard and reload filtered students", async ({ page, baseURL }) => {
  test.skip(!process.env.GATPATA_E2E_ADMIN_EMAIL || !process.env.GATPATA_E2E_ADMIN_PASSWORD, "Requires a GAT/PAT staff account in the local UAT copy");
  expect(new URL(baseURL!).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  await signInGatpatStaff(page.request);

  const dashboard = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/gatpat/admin/dashboard");
  await page.goto("/gatpat/admin/dashboard");
  const response = await dashboard;
  expect(response.status()).toBe(200);
  const { currentAcademicYear } = await response.json();
  expect(currentAcademicYear).toEqual(expect.any(Number));
  await expect(page.getByText(`ภาพรวมปีการศึกษา ${currentAcademicYear}`, { exact: true })).toBeVisible();

  const emptyQuery = "qa-no-such-student-" + Date.now();
  const url = "/gatpat/admin/students?q=" + emptyQuery;
  for (const navigate of [() => page.goto(url), () => page.reload()]) {
    const search = page.waitForResponse((r) => {
      const target = new URL(r.url());
      return target.pathname === "/api/gatpat/admin/students" && target.searchParams.get("q") === emptyQuery;
    });
    await navigate();
    const students = await search;
    expect(students.status()).toBe(200);
    expect((await students.json()).items).toEqual([]);
    await expect(page.getByRole("heading", { name: "จัดการนักเรียน" })).toBeVisible();
    await expect(page.getByPlaceholder("ค้นหาเลขบัตร ชื่อ โรงเรียน อีเมล หรือโทรศัพท์")).toHaveValue(emptyQuery);
    await expect(page.getByText("ไม่พบข้อมูลตามเงื่อนไข", { exact: true })).toBeVisible();
  }
});
