import { expect, test } from "@playwright/test";
import { registerFreshStudent } from "./support/register-fresh-student";

test("purchase catalog displays the subject hierarchy without offering unavailable exams", async ({ page }) => {
  await page.goto("/webb/products");
  const tpat = page.locator(".wb-pick-unavailable-card").filter({ hasText: "TPAT" }).first();
  const alevel = page.locator(".wb-pick-unavailable-card").filter({ hasText: "A-Level" }).first();
  const netsat = page.locator(".wb-pick-unavailable-card").filter({ hasText: "NETSAT" }).first();
  await expect(tpat.getByRole("button")).toContainText("5 วิชา");
  await tpat.getByRole("button").click();
  await expect(tpat.locator("article > strong")).toHaveText([/^TPAT1 /, /^TPAT2 /, /^TPAT3 /, /^TPAT4 /, /^TPAT5 /]);
  const art = tpat.locator("article").filter({ hasText: /TPAT2 ความถนัดศิลปกรรมศาสตร์/ }).locator("details");
  await expect(art.getByText(/TPAT21/)).toBeHidden();
  await art.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(art.locator("li")).toHaveText([/^TPAT21 /, /^TPAT22 /, /^TPAT23 /]);

  await alevel.getByRole("button", { name: /A-Level.*16 วิชา/i }).click();
  const codes = (await alevel.locator("article > strong").allTextContents()).map((label) => label.match(/\d+/)?.[0]);
  expect(codes).toEqual(["61", "62", "63", "64", "65", "66", "70", "81", "82", "83", "84", "85", "86", "87", "88", "89"]);

  await netsat.getByRole("button", { name: /NETSAT.*7 วิชา/ }).click();
  await expect(netsat.getByRole("group", { name: "ความฉลาดรู้ทั่วไป", exact: true }).locator("article")).toHaveCount(3);
  await expect(netsat.getByRole("group", { name: "ความฉลาดรู้เฉพาะด้าน", exact: true }).locator("article")).toHaveCount(4);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(art.getByText(/TPAT21/)).toBeVisible();
  await expect(netsat.getByText("ฟิสิกส์", { exact: true })).toBeVisible();
  await expect(page.locator(".wb-pick-lead")).toContainText("เลือกแล้ว 0 ชุด");
  await expect(page.locator(".wb-pick-unavailable-card").getByRole("checkbox")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("home hero keeps both actions visible before login, after login and after logout", async ({ page, baseURL }) => {
  const actions = page.locator(".wb-hero-actions");
  const enterExam = actions.getByRole("link", { name: "เข้าสอบ", exact: true });
  const register = actions.getByRole("link", { name: "สมัคร", exact: true });
  const checkActions = async (examHref: string, registerHref: string) => {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(enterExam).toBeVisible();
      await expect(register).toBeVisible();
      await expect(enterExam).toHaveAttribute("href", examHref);
      await expect(register).toHaveAttribute("href", registerHref);
    }
  };

  await page.goto("/webb");
  await checkActions("/webb/login", "/webb/register");

  await registerFreshStudent(page.request, baseURL!);
  await page.reload();
  await checkActions("/webb/student?view=exam", "/webb/products");
  await enterExam.click();
  await expect(page).toHaveURL(/\/webb\/student\?view=exam$/);
  await page.goto("/webb");
  await expect(register).toHaveAttribute("href", "/webb/products");
  await register.click();
  await expect(page).toHaveURL(/\/webb\/products$/);

  const logout = await page.request.post("/api/webb/auth/student/logout", { headers: { origin: new URL(baseURL!).origin } });
  expect(logout.ok()).toBeTruthy();
  await page.goto("/webb");
  await checkActions("/webb/login", "/webb/register");
});

test("home conditions stay visible when the card heading is clicked", async ({ page }) => {
  await page.goto("/webb");
  const cards = page.locator(".wb-condition-card");
  await expect(cards.first()).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const card of await cards.all()) {
      await card.locator("strong").click();
      await expect(card.locator("p")).toBeVisible();
    }
  }
});

test("public and student help show configured support channels", async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /same key/.test(message.text())) errors.push(message.text());
  });
  const response = await page.request.get("/api/webb/social-settings");
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  const channels = [
    ["LINE", data.lineUrl || (data.lineId ? `https://line.me/R/ti/p/${encodeURIComponent(data.lineId)}` : "")],
    ["Facebook", data.facebookUrl],
    ["อีเมลช่วยเหลือ", data.supportEmail ? `mailto:${data.supportEmail}` : ""],
  ];
  expect(channels.filter(([, href]) => href).length).toBeGreaterThan(1);
  const check = async (title: string) => {
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog.getByRole("link")).toHaveCount(channels.filter(([, href]) => href).length);
    await expect(dialog.getByText(/เลือกช่องทางติดต่อจากการตั้งค่ากลางของระบบ|ติดต่อทีมงานผ่านช่องทางด้านล่าง/)).toHaveCount(0);
    for (const [label, href] of channels) {
      const links = dialog.getByRole("link", { name: new RegExp(`^${label}`) });
      if (href) await expect(links).toHaveAttribute("href", href);
      else await expect(links).toHaveCount(0);
    }
    await dialog.getByRole("button", { name: "ปิด", exact: true }).click();
    await expect(dialog).toBeHidden();
  };
  await page.setViewportSize({ width: 390, height: 620 });
  await page.goto("/webb");
  const floatingToggle = page.getByRole("button", { name: "เปิดเมนู Social", exact: true });
  const floatingMenu = page.getByRole("group", { name: "ช่องทาง Social & ติดต่อ" });
  const floatingChannels = channels.filter(([label, href]) => href && (label === "LINE" || label === "อีเมลช่วยเหลือ"));
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(floatingToggle).toBeVisible();
    await floatingToggle.press("Enter");
    await expect(floatingMenu.getByRole("link")).toHaveCount(floatingChannels.length);
    for (const [label, href] of floatingChannels) {
      await expect(floatingMenu.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", href);
    }
    await expect(floatingMenu.getByRole("button")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(floatingMenu).toBeHidden();
  }
  await page.setViewportSize({ width: 390, height: 620 });
  await page.getByRole("button", { name: "เปิดเมนู", exact: true }).click();
  await page.getByRole("button", { name: "ขอความช่วยเหลือ" }).click();
  await check("เราพร้อมช่วยเหลือ");

  await registerFreshStudent(page.request, baseURL!);
  await page.goto("/webb/student");
  await page.getByRole("button", { name: "เปิดเมนู", exact: true }).click();
  await page.getByRole("navigation", { name: "เมนูผู้เข้าสอบ" }).getByRole("button", { name: "ขอความช่วยเหลือ" }).click();
  await check("ขอความช่วยเหลือ");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "เปิดเมนูบัญชีผู้เข้าสอบ" }).click();
  await page.getByRole("navigation", { name: "เมนูบัญชี" }).getByRole("button", { name: "ขอความช่วยเหลือ" }).click();
  await check("ขอความช่วยเหลือ");
  expect(errors).toEqual([]);
});

test("home shows the four main catalog cards in order and links to their subject details", async ({ page }) => {
  const catalog = page.waitForResponse((response) => response.url().includes("/api/webb/home-catalog"));
  await page.goto("/webb");
  const response = await catalog;
  expect(response.ok()).toBe(true);
  expect(new URL(response.url()).searchParams.get("includeTutors")).toBe("0");
  const { data } = await response.json() as { data: import("../../src/components/webb/home-catalog-client").PublicHomeFamily[] };
  const cards = page.locator(".wb-subject-card");
  await expect(cards).toHaveCount(4);
  await expect(page.getByText("2,700+", { exact: true })).toHaveCount(0);
  for (const [index, code] of ["TGAT", "TPAT", "ALEVEL", "NETSAT"].entries()) {
    const family = data.find((item) => item.code === code)!;
    const card = cards.nth(index);
    await expect(card.getByRole("heading", { name: `${family.name} ${family.homeSubtitle}`.trim(), exact: true })).toBeVisible();
    await expect(card).not.toContainText(/พร้อมสั่งซื้อ/);
    if (family.saleAvailable) {
      const details = card.getByRole("link", { name: "ดูรายละเอียด" });
      await expect(details).toBeVisible();
      const href = await details.getAttribute("href");
      expect(new URL(href ?? "", page.url()).searchParams.get("family")).toBe(family.code);
    } else {
      await expect(card.getByRole("button", { name: `ดูรายละเอียด ${family.name} (ยังไม่เปิดขาย)` })).toBeDisabled();
    }
  }
});

test("A-Level wraps its grouped sets and displays parts without a tutor", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const catalog = page.waitForResponse((response) => response.url().includes("/api/webb/home-catalog"));
  await page.goto("/webb/a-level");
  const { data } = await (await catalog).json();
  const noTutorSet = data[0]?.sets.find((set: { parts: { title: string; tutor: unknown }[] }) => set.parts.some((part) => !part.tutor));
  expect(noTutorSet).toBeTruthy();
  const groups = page.locator(".wb-exam-subject-group");
  await expect(groups.first()).toBeVisible();
  if (noTutorSet.subjectName) {
    await page.getByRole("group", { name: noTutorSet.subjectName, exact: true }).getByRole("button", { name: `ข้อสอบชุด ${noTutorSet.name}`, exact: true }).click();
  }
  const noTutorPart = noTutorSet.parts.find((part: { tutor: unknown }) => !part.tutor);
  await expect(page.getByRole("heading", { name: noTutorPart.title, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileSelect = page.getByRole("combobox", { name: "เลือกชุดข้อสอบ" });
  await expect(mobileSelect).toBeVisible();
  await mobileSelect.click();
  await expect(page.getByRole("option", { name: `${noTutorSet.subjectName} · ข้อสอบชุด ${noTutorSet.name}`, exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("mobile menu opens across the viewport immediately below the header", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/webb");
  const toggle = page.locator(".wb-menu-toggle");
  await toggle.click();
  const menu = page.getByRole("navigation", { name: "เมนูมือถือ" });
  await expect(menu).toBeVisible();
  await expect.poll(async () => Math.round((await menu.boundingBox())?.width ?? 0)).toBe(390);
  const header = await page.locator(".wb-header-inner").boundingBox();
  const panel = await menu.boundingBox();
  expect(panel?.y).toBe((header?.y ?? 0) + (header?.height ?? 0));
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(menu).toBeHidden();
});

test("TGAT applies the signed-in student's session to the selected set CTA", async ({ page, baseURL }) => {
  expect(baseURL).toBeTruthy();
  const catalog = await page.request.get("/api/webb/home-catalog?family=TGAT");
  const { data } = await catalog.json();
  const readySet = data[0]?.sets.find((set: { saleAvailable: boolean }) => set.saleAvailable);
  expect(readySet).toBeTruthy();
  const url = `/webb/tgat?setId=${encodeURIComponent(readySet.id)}`;
  const signup = page.locator(".wb-subject-buy-btn");
  await page.goto(url);
  await expect(signup).toHaveAttribute("href", /\/webb\/register\?/);
  await registerFreshStudent(page.request, baseURL!);
  await page.reload();
  await expect(signup).toHaveAttribute("href", /\/webb\/products\?/);
  const destination = new URL((await signup.getAttribute("href"))!, baseURL!);
  expect(destination.searchParams.get("setId")).toBe(readySet.id);
});

test("TGAT displays complete tutor profiles in two columns on desktop and one on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const response = await page.request.get("/api/webb/home-catalog?family=TGAT&imageUrls=1");
  expect(response.ok()).toBeTruthy();
  type Tutor = { tutor: string; image: string; education: string; experience: string; bullets: string[] };
  type Part = { title: string; tutor: Tutor | null };
  const sets: { id: string; parts: Part[] }[] = (await response.json()).data[0]?.sets ?? [];
  const hasCompleteProfile = (part: Part) => part.tutor?.image && part.tutor.education && part.tutor.experience && part.tutor.bullets.length;
  const set = sets.find((item) => item.parts.length > 1 && item.parts.some(hasCompleteProfile));
  const part = set?.parts.find(hasCompleteProfile);
  test.skip(!part?.tutor, "Requires a multi-part TGAT set with a complete saved tutor profile");
  const tutor = part!.tutor!;
  await page.goto(`/webb/tgat?family=TGAT&setId=${encodeURIComponent(set!.id)}`);
  const cards = page.locator(".wb-tutor-card");
  const card = cards.filter({ has: page.getByRole("heading", { name: part!.title, exact: true }) });
  await expect(card.getByText(tutor.tutor, { exact: true })).toBeVisible();
  await expect(card.getByText(tutor.education, { exact: true })).toBeVisible();
  await expect(card.getByText(tutor.experience, { exact: true })).toBeVisible();
  await expect(card.getByRole("listitem")).toHaveText(tutor.bullets);
  const photo = card.getByRole("img", { name: tutor.tutor });
  await expect(photo).toBeVisible();
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await expect(cards).toHaveCount(set!.parts.length);
  const firstCard = (await cards.nth(0).boundingBox())!;
  const secondCard = (await cards.nth(1).boundingBox())!;
  expect(secondCard.x).toBeGreaterThanOrEqual(firstCard.x + firstCard.width);
  expect(secondCard.y).toBe(firstCard.y);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(card.getByText(tutor.education, { exact: true })).toBeVisible();
  const firstMobileCard = (await cards.nth(0).boundingBox())!;
  const secondMobileCard = (await cards.nth(1).boundingBox())!;
  expect(secondMobileCard.x).toBe(firstMobileCard.x);
  expect(secondMobileCard.y).toBeGreaterThanOrEqual(firstMobileCard.y + firstMobileCard.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
