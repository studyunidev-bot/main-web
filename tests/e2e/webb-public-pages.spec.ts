import { expect, test } from "@playwright/test";
import { registerFreshStudent } from "./support/register-fresh-student";
import type { PublicHomeFamily } from "../../src/components/webb/home-catalog-client";

test("purchase catalog displays the subject hierarchy without offering unavailable exams", async ({ page }) => {
  const catalog = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/webb/home-catalog" && url.searchParams.get("includeTutors") === "names";
  });
  await page.goto("/webb/products");
  const response = await catalog;
  expect(response.ok()).toBe(true);
  const { data: families } = await response.json() as { data: PublicHomeFamily[] };
  const tpatFamily = families.find((family) => family.code === "TPAT")!;
  const artsGroup = tpatFamily.subjects.find(({ group }) => group?.code === "TPAT2")!.group!;
  const artsRoot = tpatFamily.subjects.find(({ id, code }) => artsGroup.rootSubjectId ? id === artsGroup.rootSubjectId : code === "TPAT2");
  const artsName = artsRoot?.name ?? artsGroup.name;
  const tpatNames = ["TPAT1", "TPAT2", "TPAT3", "TPAT4", "TPAT5"].map((code) =>
    code === "TPAT2" ? artsName : tpatFamily.subjects.find((subject) => subject.code === code)!.name,
  );
  const artsSubjects = tpatFamily.subjects.filter((subject) => subject.group?.id === artsGroup.id && subject.id !== artsRoot?.id);
  const subjectCards = page.locator(".wb-pick-subject-catalog");
  const tpat = subjectCards.filter({ has: page.getByRole("button", { name: /^TPAT\b/ }) });
  const alevel = subjectCards.filter({ has: page.getByRole("button", { name: /^A-Level\b/i }) });
  const netsat = subjectCards.filter({ has: page.getByRole("button", { name: /^NETSAT\b/ }) });
  await expect(tpat.getByRole("button")).toContainText("5 วิชา");
  await tpat.getByRole("button").click();
  await expect(tpat.locator("article > strong")).toHaveText(tpatNames);
  const expectClosedSets = async (family: PublicHomeFamily, card: typeof tpat) => {
    for (const subject of family.subjects.filter(({ id, code, group }) =>
      family.code !== "TPAT" || !group || (group.rootSubjectId ? group.rootSubjectId === id : group.code === code),
    )) {
      const sets = family.sets.filter((set) => set.subjectId === subject.id);
      if (sets.length === 0 || sets.some((set) => set.saleAvailable)) continue;
      const row = card.locator("article").filter({ has: page.getByText(subject.name, { exact: true }) });
      const buttons = row.getByRole("button", { name: /^ชุด / });
      await expect(buttons).toHaveText(sets.map((set) => `ชุด ${set.name}`));
      for (const button of await buttons.all()) await expect(button).toBeDisabled();
    }
  };
  await expectClosedSets(tpatFamily, tpat);
  const art = tpat.locator("article").filter({ has: page.getByText(artsName, { exact: true }) }).locator("details");
  await expect(art).toHaveCount(artsSubjects.length ? 1 : 0);
  if (artsSubjects.length) {
    await expect(art.locator("li").first()).toBeHidden();
    await art.locator("summary").press("Enter");
    await expect(art.locator("li")).toHaveCount(artsSubjects.length);
    await expect(art.locator("li")).toContainText(artsSubjects.map(({ name }) => name));
  }

  const alevelFamily = families.find((family) => family.code.replaceAll("-", "") === "ALEVEL")!;
  const alevelSubjects = alevelFamily.subjects;
  await expect(alevel.getByRole("button")).toContainText(`${alevelSubjects.length} วิชา`);
  await alevel.getByRole("button").click();
  const sortedAlevel = [...alevelSubjects].sort((left, right) => left.code.localeCompare(right.code, "en", { numeric: true }));
  await expect(alevel.locator("article > strong")).toHaveText(sortedAlevel.map(({ name }) => name));
  await expectClosedSets(alevelFamily, alevel);

  await netsat.getByRole("button", { name: /NETSAT.*7 วิชา/ }).click();
  await expect(netsat.getByRole("group", { name: "ความฉลาดรู้ทั่วไป", exact: true }).locator("article")).toHaveCount(3);
  await expect(netsat.getByRole("group", { name: "ความฉลาดรู้เฉพาะด้าน", exact: true }).locator("article")).toHaveCount(4);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(netsat.getByText("ฟิสิกส์", { exact: true })).toBeVisible();
  await expectClosedSets(families.find((family) => family.code === "NETSAT")!, netsat);
  await expect(page.locator(".wb-pick-lead")).toContainText("เลือกแล้ว 0 ชุด");
  await expect(page.locator(".wb-pick-list")).not.toContainText(/ยังไม่เปิดขาย|ยังไม่พร้อมซื้อ|ข้อสอบยังไม่พร้อม/);
  await expect(page.locator(".wb-pick-unavailable-card").getByRole("checkbox")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("purchase catalog opens nested TPAT arts subjects with Enter", async ({ page }) => {
  const group = { id: "arts", code: "TPAT2", name: "ความถนัดด้านศิลปกรรมศาสตร์", position: 0, rootSubjectId: "arts-root" };
  const subjects = [
    { id: "arts-root", code: group.code, name: group.name, group },
    { id: "visual-arts", code: "TPAT21", name: "ทัศนศิลป์", group },
    { id: "music", code: "TPAT22", name: "ดนตรี", group },
    { id: "dance", code: "TPAT23", name: "นาฏศิลป์", group },
  ];
  const family: PublicHomeFamily = {
    id: "tpat", code: "TPAT", name: "TPAT", homeSubtitle: "", description: "", homeCoverImage: "",
    position: 0, purchaseDisplay: null, subjects, saleOpenSetCount: 0, saleAvailable: false,
    sets: [{ id: "arts-set", code: "arts-set", name: "ชุดฝึก", position: 1, subjectId: "visual-arts",
      subjectName: "ทัศนศิลป์", subjectGroupName: group.name, saleOpen: false, saleAvailable: false,
      durationMinutes: null, price: null, packages: [], parts: [] }],
  };
  await page.route("**/api/webb/home-catalog?*", (route) => route.fulfill({ json: { ok: true, data: [family] } }));
  await page.goto("/webb/products");
  const tpat = page.locator(".wb-pick-unavailable-card").filter({ hasText: "TPAT" });
  await expect(tpat.getByRole("button")).toContainText("1 วิชา");
  await tpat.getByRole("button").click();
  const art = tpat.locator("details");
  await expect(art.locator("li").first()).toBeHidden();
  await art.locator("summary").press("Enter");
  await expect(art.locator("li").filter({ hasText: "ทัศนศิลป์" }).getByRole("button", { name: "ชุด ชุดฝึก", exact: true })).toBeDisabled();
  await expect(art.locator("li > span")).toHaveText(["ทัศนศิลป์", "ดนตรี", "นาฏศิลป์"]);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(art.locator("li").first()).toBeVisible();
  await expect(tpat.getByRole("checkbox")).toHaveCount(0);
});

test("purchase catalog totals only selectable primary subject sets", async ({ page }) => {
  const sets = ["A", "B", "C", "D"].map((name, position) => ({
    id: `set-${name}`, code: name, name, position, subjectId: "physics", subjectName: "ฟิสิกส์", subjectGroupName: null,
    saleOpen: name !== "C", saleAvailable: name !== "C", durationMinutes: 90,
    price: name === "C" ? null : 100, packages: [], parts: [],
  }));
  const family: PublicHomeFamily = {
    id: "netsat", code: "NETSAT", name: "NETSAT", homeSubtitle: "", description: "", homeCoverImage: "", position: 0,
    purchaseDisplay: null, subjects: [{ id: "physics", code: "PHYSICS", name: "ฟิสิกส์", group: null }],
    saleOpenSetCount: 3, saleAvailable: true, sets,
  };
  const data = sets.filter(({ name }) => name !== "C").map((set, index) => ({
    product: { id: `product-${set.name}`, name: "ข้อสอบฟิสิกส์" },
    offer: { id: `offer-${set.name}`, name: `ฟิสิกส์ ชุด ${set.name}`, price: 100, payPrice: 125 + index * 10, isPrimary: true },
    examSet: { ...set, familyCode: family.code, questionCount: 30 },
    visibility: "AVAILABLE",
    readiness: { purchasable: true, offerSaleStatus: true, reasons: [] },
  }));
  await page.route("**/api/webb/home-catalog?*", (route) => route.fulfill({ json: { ok: true, data: [family] } }));
  await page.route("**/api/webb/catalog", (route) => route.fulfill({ json: { ok: true, data: [
    { ...data[0], offer: { ...data[0].offer, id: "secondary", payPrice: 990, isPrimary: false } }, ...data,
  ] } }));
  await page.route("**/api/webb/orders", (route) => {
    if (route.request().method() === "POST") {
      const now = Date.now();
      return route.fulfill({ json: {
        ok: true, simulatorEnabled: true, serverTime: new Date(now).toISOString(),
        data: { orderRef: "DEMO-260", chargedAmount: 260, status: "PENDING", items: [{}, {}], expiresAt: new Date(now + 60_000).toISOString() },
      } });
    }
    return route.fulfill({ json: { ok: true, simulatorEnabled: true, data: [{
      status: "PAID", purchases: [{ examSetId: "set-D", revocation: null }],
    }] } });
  });
  await page.goto("/webb/products");
  await page.getByRole("button", { name: /NETSAT.*1 วิชา/ }).press("Enter");
  const closedSet = page.getByRole("button", { name: "ชุด C", exact: true });
  await expect(closedSet).toBeDisabled();
  await expect(closedSet).toHaveCSS("background-color", "rgb(245, 245, 245)");
  await expect(page.getByRole("button", { name: "ชุด D (มีสิทธิ์สอบแล้ว)" })).toBeDisabled();
  const setA = page.getByRole("button", { name: "ชุด A", exact: true });
  await expect(setA).toBeEnabled();
  await expect(setA).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await setA.click();
  await expect(setA).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await page.getByRole("button", { name: "ชุด B", exact: true }).click();
  await expect(page.locator(".wb-pick-lead")).toContainText("เลือกแล้ว 2 ชุด");
  await page.getByRole("button", { name: /ถัดไป/ }).click();
  await expect(page.locator(".wb-review-total")).toHaveText(/ยอดชำระทั้งหมด \(2 ชุด\)260 บาท/);
  await expect(page.getByText("ตรวจสอบรายการก่อนทดลองชำระเงิน ระบบจะบันทึกผล Demo โดยไม่มีการตัดเงินจริง", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^ทดลองชำระเงิน 260 บาท/ }).click();
  const payment = page.getByRole("dialog", { name: "ทดสอบการชำระเงิน" });
  for (const name of ["ทดสอบชำระเงินสำเร็จ", "ทดสอบ: ไม่สำเร็จ", "ทดสอบ: ยกเลิก", "ทดสอบ: หมดเวลา"]) {
    await expect(payment.getByRole("button", { name, exact: true })).toBeEnabled();
  }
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

test("home registration steps identify payment as a demo", async ({ page }) => {
  await page.goto("/webb");
  const steps = page.locator("#steps");
  for (const width of [1440, 402]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(steps.getByRole("heading", { name: "ชำระเงินจำลอง (Demo)", exact: true })).toBeVisible();
    await expect(steps.getByText("ทดลองชำระเงินโดยไม่มีการตัดเงินจริง", { exact: true })).toBeVisible();
  }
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
