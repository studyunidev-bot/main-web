# WebB Closeout — แผนปิดงาน 100% (หน้าบ้าน + หลังบ้าน)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ปิดงาน WebB ทั้งหลังบ้าน (Admin API/DB/Playwright) และหน้าบ้าน (Student journey) ด้วยหลักฐาน Playwright Browser + DB readback จริง บน Dev App `127.0.0.1:3003` + PostgreSQL local ให้ครบ Formal Runtime จาก 0/107 ไปถึง 107/107

**Architecture:** Next.js 16 route handlers + Prisma/PostgreSQL; ไม่เพิ่ม route ใหม่ ไม่เปลี่ยน UI; ใช้ test database แยก (`studyunith_webb_closeout_YYYYMMDD`) สำหรับ write tests และใช้ local dev `3003` สำหรับ Playwright read-only/authenticated flows ที่ไม่มี side-effect บน production data

**Tech Stack:** Next.js 16, React 19, TypeScript, Prisma 6, PostgreSQL, Zod, Node test runner, Playwright

**Spec:** [`WEBB_SCREEN_API_CLOSURE.md`](../../sdlc/03-development/WEBB_SCREEN_API_CLOSURE.md), [`WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`](../../sdlc/03-development/WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md), [`แผนหลักปิดงาน.md`](./แผนหลักปิดงาน.md)

## Global Constraints

- WebB เท่านั้น; ไม่เปลี่ยน WebA, Shared Auth, Production data, หรือ UI ของ WebB screen ใดโดยไม่ได้รับ written owner approval ระบุ screen นั้น
- ทุก write test ใช้ synthetic ID ใน transaction ROLLBACK หรือ isolated test DB เท่านั้น; ไม่เขียนลง production DB โดยไม่มี exact SQL + exact target ที่ owner approve แยก
- ไม่ commit credential, cookie, JWT, storage state, `.env.e2e.local` ลงใน repo
- ทุก migration ต้อง read-only preflight + exact SQL + owner approval ก่อน apply
- ก่อนแก้ Next.js code ให้อ่าน `node_modules/next/dist/docs/` guide ที่เกี่ยวข้อง; หลังแก้ code ให้รัน `graphify update .`
- ใช้ React Icons ทุก edit/delete button; ใช้ `WebBAdminTable` และ `AdminSelect` primitives ที่มีอยู่
- แหล่งอ้างอิง 107-row acceptance matrix คือ `WEBB_SCREEN_API_CLOSURE.md`; ห้ามใช้ source test count แทน Runtime evidence

## สถานะเริ่มต้น (ก่อนเริ่มแผนนี้)

| Gate | สถานะ | หลักฐาน |
|---|---|---|
| TypeScript | PASS | `npx tsc --noEmit --incremental false` ผ่าน |
| Source tests | 435/435 pass, 0 skip | `WEBB_RUN_LOCAL_DB_TESTS=1 bash scripts/test-webb.sh` |
| Playwright Admin read-only | 38/46 PASS, 8 SKIP | Fresh headed login; 8 cases skip เป็น write-gated/conditional |
| DB schema | 22/22 migrations, 36 WebB tables | local `studyunith_gatpat_a_next.public` |
| Formal Runtime | **0/107** | ยังไม่มี authenticated Browser+DB write evidence ครบ |
| TGAT taxonomy | DRAFT | Family TGAT + Group ชุด A + 3 subjects; ยังไม่มี Set/ข้อสอบ/เผยแพร่ |
| Paysoo integration | ไม่เริ่ม | รอ credentials + provider contract จาก owner |

## Review Focus

- Admin role/permission PATCH ต้องไม่อนุญาต non-Super-Admin เปลี่ยน Super Admin role หรือลบ Super Admin คนสุดท้าย (Task 2)
- Demo payment simulator ต้องเป็น idempotent: replay ที่เหมือนเดิมต้องไม่สร้าง entitlement ซ้ำและต้องมี audit log (Task 4 / Task 7)
- Published Version ต้องไม่ถูกแก้; author submit ต้องไม่ข้าม reviewer (Task 3)
- Student trial timer ต้องรอดจาก page reload ในเซสชันเดิม และไม่สร้าง result ถาวร; paid timer หมดแล้วต้องไม่อนุญาต save ใหม่ (Task 6 / Task 8)
- Ranking ต้องซ่อน cohort ที่มีน้อยกว่า 10 คน; student ต้องเห็นเฉพาะ rank ของตัวเอง ไม่เห็นชื่อคนอื่น (Task 9)

---

## Task 0: Baseline verification และ environment gate

**Files:**
- Read: `docs/sdlc/03-development/WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`
- Read: `playwright.config.ts`
- Read: `scripts/test-webb.sh`
- Read: `tests/e2e/auth.setup.ts` (ถ้ามี)

**Interfaces:**
- Produces: สถานะ environment ที่ตรวจสอบแล้ว ก่อนเริ่ม Task 1–9

- [ ] **Step 1: ตรวจ local DB migration state**

  ```bash
  npx prisma migrate status
  ```
  Expected: 22/22 migrations applied, no pending migrations

- [ ] **Step 2: รัน source tests เพื่อยืนยัน baseline**

  ```bash
  bash scripts/test-webb.sh
  ```
  Expected: 435 pass, 0 fail (อาจมี skip)

- [ ] **Step 3: ตรวจ TypeScript**

  ```bash
  npx tsc --noEmit --incremental false
  ```
  Expected: 0 errors

- [ ] **Step 4: ตรวจ dev server ที่ port 3003**

  ```bash
  curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3003/webb/admin/dashboard
  ```
  Expected: 200 หรือ redirect 302 (ถ้า redirect ให้ตรวจว่า server ตอบสนอง)

- [ ] **Step 5: ยืนยัน Playwright config ชี้ port 3003**

  อ่าน `playwright.config.ts`; ยืนยัน `baseURL` เป็น `http://127.0.0.1:3003`

- [ ] **Step 6: ยืนยัน git tree clean**

  ```bash
  git diff --check
  ```
  Expected: ไม่มี trailing whitespace errors

---

## Task 1: Admin session, role, และ SEC-001 gate

**Files:**
- Modify: `src/app/api/webb/admin/session/route.ts` (เฉพาะถ้าพบ gap)
- Modify: `src/server/webb/permissions.ts` (เฉพาะถ้าพบ gap)
- Test: `tests/webb/admin-session.test.ts`
- Evidence: append to `docs/sdlc/03-development/WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: PostgreSQL `webb_admin_sessions`, `webb_admin_memberships`, `webb_admin_roles`
- Produces: session projection `{ userId, roles[], permissions{} }` ที่ deterministic; logout ที่ revokes cookie

- [ ] **Step 1: อ่าน session route source เพื่อทำความเข้าใจ current projection**

  ```bash
  head -80 src/app/api/webb/admin/session/route.ts
  ```

- [ ] **Step 2: รัน unit tests สำหรับ session/role**

  ```bash
  node --test tests/webb/admin-session.test.ts
  ```
  Expected: PASS (single role, two active memberships, Super Admin override)

- [ ] **Step 3: ตรวจ last-Super-Admin protection ใน access PATCH**

  อ่าน `src/app/api/webb/admin/access/route.ts`; ยืนยันมี guard ป้องกัน downgrade Super Admin คนสุดท้าย

- [ ] **Step 4: Playwright — fresh Admin login และ GET session**

  รัน Playwright spec ที่ทำ fresh login; GET `/api/webb/admin/session`; บันทึก HTTP 200 + role JSON

- [ ] **Step 5: Playwright — logout ทำงาน**

  POST logout; GET `/api/webb/admin/session` ซ้ำ; expected HTTP 401

- [ ] **Step 6: Commit**

  ```bash
  git add src/app/api/webb/admin/session/ src/server/webb/permissions.ts tests/webb/admin-session.test.ts
  git commit -m "feat(webb): verified admin session projection and logout revocation"
  ```

---

## Task 2: Admin write journeys — Students, Settings, Admin Roles

**Files:**
- Modify: `src/app/api/webb/admin/students/route.ts` (เฉพาะถ้าพบ gap)
- Modify: `src/app/api/webb/admin/access/route.ts` (เฉพาะถ้าพบ gap)
- Modify: `src/app/api/webb/admin/settings/route.ts` (เฉพาะถ้าพบ gap)
- Test: `tests/webb/admin-students.test.ts`, `tests/webb/admin-settings.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: Task 1 session/role projection
- Produces: verified create/edit/status/soft-delete สำหรับ Students; verified PATCH สำหรับ settings; verified access membership read

- [ ] **Step 1: Playwright — Admin Students GET ด้วย fresh session**

  GET `/api/webb/admin/students`; expected 200 + JSON array; บันทึก row count vs `SELECT COUNT(*) FROM webb_students`

- [ ] **Step 2: Playwright — student search filter**

  GET `/api/webb/admin/students?q=test`; expected 200; validate `data` array เป็น filtered subset

- [ ] **Step 3: Write test (isolated DB) — student create/edit/status/soft-delete**

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/admin-students.test.ts
  ```
  Expected: PASS: create, update, status toggle, soft-delete; ทุก case ใช้ ROLLBACK

- [ ] **Step 4: Playwright — Admin Settings GET + PATCH sales**

  GET `/api/webb/admin/settings`; expected 200; PATCH key `sales`; reload GET; ยืนยัน value เปลี่ยน

- [ ] **Step 5: Playwright — Admin Settings PATCH social**

  PATCH key `social` ด้วย valid fields; reload GET; ยืนยัน value ตรงกัน

- [ ] **Step 6: Playwright — Admin Roles GET**

  GET `/api/webb/admin/access`; expected 200 + array ของ memberships; บันทึก vs DB count

- [ ] **Step 7: Write test — Admin PATCH membership**

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/admin-settings.test.ts
  ```
  Expected: PASS: settings read/write; access membership read

- [ ] **Step 8: Commit**

  ```bash
  git add src/app/api/webb/admin/ tests/webb/
  git commit -m "feat(webb): verified admin students/settings/roles write paths"
  ```

---

## Task 3: Exam authoring, review, publish lifecycle (ADM-04 to ADM-12)

**Files:**
- Read: `src/app/api/webb/admin/exam-versions/[id]/publish/route.ts`
- Read: `src/app/api/webb/admin/exam-versions/[id]/review/route.ts`
- Read: `src/app/api/webb/admin/exam-sets/route.ts`
- Test: `tests/webb/exam-authoring.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: TGAT taxonomy (Family, Subject Group, Subject) ที่ SEEDED; exam-sets + parts + versions APIs
- Produces: Published Version ที่ immutable; Public catalog ที่ bind Published Version; trial/paid eligibility ตาม Published Version

- [ ] **Step 1: ยืนยัน TGAT taxonomy ใน DB**

  ```bash
  npx prisma db execute --stdin <<'SQL'
  SELECT code, "displayName" FROM "webb_exam_families" WHERE code = 'TGAT';
  SQL
  ```
  Expected: row พบ TGAT

- [ ] **Step 2: สร้าง Exam Set + Part ผ่าน API ใน isolated DB**

  POST `/api/webb/admin/exam-sets`; POST `/api/webb/admin/exam-sets/[id]/parts`; ยืนยัน HTTP 201 + DB row

- [ ] **Step 3: สร้าง Draft Version และ upload artifact**

  POST `/api/webb/admin/exam-versions`; POST artifact; ยืนยัน DRAFT status ใน DB

- [ ] **Step 4: Author submit → Reviewer approve → Publish**

  PATCH version/review (submit); PATCH ด้วย reviewer identity (approve); POST version/publish ด้วย publisher; ยืนยัน Published immutability (PUT ถูก reject 403/409)

- [ ] **Step 5: ยืนยัน Published Version ใน public catalog**

  GET `/api/webb/catalog`; ยืนยัน Published set ปรากฏ; Draft ไม่ปรากฏ

- [ ] **Step 6: Write test ครอบ Published immutability**

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/exam-authoring.test.ts
  ```
  Expected: PASS: draft-editable, reviewer-rejects, published-immutable

- [ ] **Step 7: Commit**

  ```bash
  git add tests/webb/exam-authoring.test.ts
  git commit -m "feat(webb): verified exam authoring publish lifecycle"
  ```

---

## Task 4: Dashboard, Orders, Finance, Payments, CSV export (ADM-01, ADM-14, ADM-15, ADM-21)

**Files:**
- Modify: `src/components/webb/WebBDashboardMetrics.tsx` (เฉพาะ API consumer ถ้า API_NOT_CONNECTED)
- Modify: `src/app/api/webb/admin/finance/route.ts` (เฉพาะถ้าพบ aggregation gap)
- Test: `tests/webb/admin-orders.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: persisted Orders, Purchases, Attempts ใน DB
- Produces: Dashboard cards/chart ที่ bind ถึง live API; CSV ที่ไม่มี fixture data; Finance totals จาก persisted amounts เท่านั้น

> [!IMPORTANT]
> Dashboard metric definition และ field mapping ต้องได้ owner approval ก่อนเปลี่ยน visible content ใดๆ; API consumer ที่ไม่เปลี่ยน label/layout ทำได้โดยไม่ต้องขอ approval

- [ ] **Step 1: Playwright — Admin Orders GET ด้วย filters**

  GET `/api/webb/admin/orders?status=PAID&page=0&limit=20`; expected 200; บันทึก total vs DB `SELECT COUNT(*) FROM webb_orders WHERE status='PAID'`

- [ ] **Step 2: Playwright — ดาวน์โหลด CSV export**

  GET `/api/webb/admin/orders/export?status=PAID`; expected 200 Content-Type `text/csv`; บันทึก row count ใน CSV vs DB

- [ ] **Step 3: ยืนยัน CSV ไม่มี fixture/mock rows**

  Parse CSV; ตรวจทุก row มี real order ID; ไม่มี "ตัวอย่าง" labels

- [ ] **Step 4: Write test — order status transitions (isolated DB)**

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/admin-orders.test.ts
  ```
  Expected: PASS: create order, mark PAID, refund authorization, replay idempotent

- [ ] **Step 5: Playwright — Finance GET**

  GET `/api/webb/admin/finance`; expected 200; บันทึก GMV ใน response vs sum ของ PAID orders ใน DB

- [ ] **Step 6: ยืนยัน Dashboard pending-ticket KPI มาจาก Dashboard GET**

  อ่าน `WebBDashboardMetrics.tsx`; ถ้า `API_NOT_CONNECTED` ให้ connect เฉพาะ KPI ที่ไม่เปลี่ยน label/layout

- [ ] **Step 7: Commit**

  ```bash
  git add src/components/webb/WebBDashboardMetrics.tsx src/app/api/webb/admin/ tests/webb/
  git commit -m "feat(webb): verified orders/finance/csv dashboard api consumer"
  ```

---

## Task 5: Student registration, session, profile (STD-01)

**Files:**
- Read: `src/app/api/webb/auth/student/`
- Read: `src/components/webb/WebBRegistrationFlow.tsx`
- Read: `src/components/webb/student/StudentProfile.tsx`
- Test: `tests/webb/student-auth.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: `WEBB_STUDENT_SESSION_SECRET` env var; Prisma `webb_students` table
- Produces: Student JWT cookie ที่ใช้กับ Student API endpoints; logout revokes cookie

- [ ] **Step 1: ยืนยัน `WEBB_STUDENT_SESSION_SECRET` ตั้งค่าใน `.env.local`**

  ```bash
  grep -c WEBB_STUDENT_SESSION_SECRET .env.local
  ```
  Expected: 1 (ต้องไม่ commit ค่าจริง)

- [ ] **Step 2: Write test (isolated DB) — student register + login + session + logout**

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/student-auth.test.ts
  ```
  Expected: PASS: register with synthetic email, login 200, GET session 200, logout, GET session 401

- [ ] **Step 3: Playwright — Student fresh login**

  เปิด Playwright ด้วย Student identity; navigate `/webb/student`; expected 200; บันทึก screenshot/title

- [ ] **Step 4: Write test — Student profile PATCH**

  PATCH `/api/webb/student/profile` ด้วย valid fields; GET profile; ยืนยัน fields ตรงกัน (ใน isolated DB)

- [ ] **Step 5: Commit**

  ```bash
  git add tests/webb/student-auth.test.ts
  git commit -m "feat(webb): verified student auth register/login/session/profile"
  ```

---

## Task 6: Public catalog และ trial exam (STD-02, STD-06 — trial path)

**Files:**
- Read: `src/app/api/webb/catalog/route.ts`
- Read: `src/app/api/webb/exam/trial/route.ts`
- Read: `src/components/webb/student/LivePublicCatalog.tsx`
- Test: `tests/webb/student-trial.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: Published Version จาก Task 3; Student session จาก Task 5 (optional — trial เป็น guest ได้)
- Produces: Public catalog ที่แสดง Published product เท่านั้น; trial timer ที่ refresh-stable; ไม่สร้าง WebbAttempt result ถาวร

- [ ] **Step 1: Playwright (anonymous) — GET `/api/webb/catalog`**

  expected 200; ยืนยัน Published set ปรากฏ; DRAFT ไม่ปรากฏ

- [ ] **Step 2: Playwright (anonymous) — Browse `/webb/products`**

  navigate `/webb/products`; ยืนยัน published catalog renders; ไม่มี fixture/static content ใน visible areas ถ้า DB ว่าง

- [ ] **Step 3: Write test — trial start, reload, expire**

  POST `/api/webb/exam/trial`; บันทึก deadline; simulate reload (GET trial ใหม่ด้วย session ID เดิม); ยืนยัน deadline เดิมยังอยู่; simulate expire; ยืนยัน expired timer ไม่ให้ start ใหม่

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/student-trial.test.ts
  ```
  Expected: PASS

- [ ] **Step 4: ยืนยัน trial ไม่สร้าง WebbAttempt result ถาวร**

  หลัง trial submit: `SELECT COUNT(*) FROM webb_exam_results WHERE "isTrialResult" = true`; expected 0

- [ ] **Step 5: Commit**

  ```bash
  git add tests/webb/student-trial.test.ts
  git commit -m "feat(webb): verified public catalog and trial exam timer"
  ```

---

## Task 7: Student checkout, payment simulator, entitlement (STD-03, STD-04, STD-05)

**Files:**
- Read: `src/app/api/webb/orders/route.ts`
- Read: `src/app/api/webb/orders/[id]/pay/route.ts`
- Read: `src/app/api/webb/exam/entitlements/route.ts`
- Read: `src/components/webb/student/LiveCheckout.tsx`
- Test: `tests/webb/student-checkout.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: Student session (Task 5); Published Offer จาก catalog (Task 3)
- Produces: Order ที่ persist; Payment Simulator ที่ idempotent; Entitlement ที่ verified ก่อน exam start

> [!IMPORTANT]
> Payment Simulator ต้อง explicitly labeled as demo; ไม่ call Paysoo API จริงจนกว่าจะได้ credentials + contract approval

- [ ] **Step 1: Write test — order create idempotency**

  POST `/api/webb/orders` สองครั้งด้วย payload เดียวกัน; expected ครั้งที่ 2 return existing order ไม่ create ใหม่

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/student-checkout.test.ts
  ```
  Expected: PASS: idempotent create, four simulator outcomes (PAID/FAILED/replay/REFUND), entitlement on PAID

- [ ] **Step 2: Write test — payment simulator สี่ outcomes**

  PENDING → PAID: entitlement created; PENDING → FAILED: ไม่มี entitlement; replay PAID: ไม่สร้าง duplicate; REFUND_AUTHORIZED: entitlement mark; ทุก case ใช้ isolated DB + ROLLBACK

- [ ] **Step 3: Playwright — Student checkout flow**

  Navigate `/webb/products`; select product; go through checkout; use payment simulator; reload; ยืนยัน entitlement แสดงใน purchased exams section

- [ ] **Step 4: ยืนยัน DB readback หลัง payment**

  ```sql
  SELECT o.status, p.id FROM webb_orders o
  JOIN webb_purchases p ON p."orderId" = o.id
  WHERE o."studentId" = '[test-student-id]';
  ```
  Expected: order status = PAID, purchase row exists

- [ ] **Step 5: Commit**

  ```bash
  git add tests/webb/student-checkout.test.ts
  git commit -m "feat(webb): verified checkout payment-simulator entitlement"
  ```

---

## Task 8: Paid exam attempt, submit, scoring, results (STD-06, STD-07)

**Files:**
- Read: `src/app/api/webb/exam/attempts/route.ts`
- Read: `src/app/api/webb/exam/attempts/[id]/submit/route.ts`
- Read: `src/components/webb/student/ExamRoom.tsx`
- Read: `src/components/webb/student/StudentResults.tsx`
- Test: `tests/webb/student-exam.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: Entitlement จาก Task 7; Published Version จาก Task 3
- Produces: Attempt ที่ persist พร้อม server deadline; Result ที่ score จาก Published answer key; Student เห็น result ใน history

- [ ] **Step 1: Write test — attempt start, save, reconnect, submit**

  POST attempts; GET attempt (reconnect); PATCH save answers; POST submit; ยืนยัน Attempt status = SUBMITTED และ Result created

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/student-exam.test.ts
  ```
  Expected: PASS

- [ ] **Step 2: Write test — expired attempt reject late save**

  สร้าง Attempt ด้วย deadline ที่ผ่านแล้ว; PATCH save; expected 409 หรือ 410

- [ ] **Step 3: Write test — double-submit idempotency**

  POST submit สองครั้งด้วย Attempt ID เดิม; expected ครั้งที่ 2 return existing result ไม่สร้าง duplicate

- [ ] **Step 4: Playwright — Student รัน exam ใน browser**

  Navigate `/webb/exam`; start exam; answer questions; submit; reload; ยืนยัน result แสดงใน `/webb/results`

- [ ] **Step 5: ยืนยัน scoring ใน DB**

  ```sql
  SELECT score, "totalScore" FROM webb_exam_results WHERE "studentId" = '[test-id]';
  ```
  Expected: score ตรงกับ answered questions vs Published answer key

- [ ] **Step 6: Commit**

  ```bash
  git add tests/webb/student-exam.test.ts
  git commit -m "feat(webb): verified paid exam attempt submit scoring results"
  ```

---

## Task 9: Ranking, Solutions, retry request (STD-08, STD-09, ADM-17)

**Files:**
- Read: `src/app/api/webb/student/ranking/route.ts`
- Read: `src/app/api/webb/student/solutions/route.ts`
- Read: `src/app/api/webb/student/requests/route.ts`
- Read: `src/app/api/webb/admin/approvals/route.ts`
- Test: `tests/webb/student-ranking.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: Results จาก Task 8; Published Solutions จาก Task 3
- Produces: Ranking ที่ private; suppress cohort < 10; Solutions ที่ต้องมี paid entitlement; Retry request ที่ idempotent

- [ ] **Step 1: Write test — Ranking ซ่อน cohort < 10**

  สร้าง Results 5 คน; GET ranking; expected empty หรือ suppressed response

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/student-ranking.test.ts
  ```
  Expected: PASS

- [ ] **Step 2: Write test — Ranking แสดงเมื่อ cohort ≥ 10**

  สร้าง Results 10+ คน; GET ranking ด้วย student ID; ยืนยัน rank แสดง; ยืนยัน ไม่มีชื่อคนอื่น leak

- [ ] **Step 3: Write test — Solutions ต้องมี entitlement**

  GET `/api/webb/student/solutions` โดยไม่มี entitlement; expected 403; GET ด้วย entitlement; expected 200

- [ ] **Step 4: Write test — retry request idempotency + Admin approve**

  POST `/api/webb/student/requests`; POST ซ้ำ; expected existing request; Admin PATCH approve; ยืนยัน Attempt reset eligibility ใน DB

- [ ] **Step 5: Playwright — Student ดู Ranking และ Solutions**

  Navigate `/webb/ranking`; ยืนยัน rank แสดงหรือ empty-state ที่ถูกต้อง; `/webb/solutions`; ยืนยัน solutions แสดง

- [ ] **Step 6: Commit**

  ```bash
  git add tests/webb/student-ranking.test.ts
  git commit -m "feat(webb): verified ranking solutions retry-request"
  ```

---

## Task 10: Admin Results, Approvals, Entitlements, Attempts (ADM-16, ADM-17, ADM-18, ADM-19)

**Files:**
- Read: `src/components/webb/WebBAdminResultsScreen.tsx`
- Read: `src/components/webb/WebBExamApprovals.tsx`
- Read: `src/components/webb/admin/AdminAttemptsScreen.tsx`
- Read: `src/components/webb/admin/AdminEntitlementsScreen.tsx`
- Test: `tests/webb/admin-results.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: Results จาก Task 8; Requests จาก Task 9; Entitlements จาก Task 7
- Produces: Admin Results screen ที่ bind API ด้วย real data; Approvals paginate server-side; Entitlement revoke ที่ audit

- [ ] **Step 1: Playwright — Admin Results GET**

  GET `/api/webb/admin/results?productId=[id]`; expected 200; บันทึก vs DB count

- [ ] **Step 2: Playwright — Admin Results publication**

  POST publish result ด้วย admin identity; ยืนยัน Student เห็น result ใน `/api/webb/student/results`; ยืนยัน audit log row

- [ ] **Step 3: Playwright — Admin Approvals pagination**

  GET `/api/webb/admin/approvals?page=0&limit=10`; ถ้ามี request > 10 ตรวจ page=1 ด้วย; expected ไม่ truncate ที่ row 50

- [ ] **Step 4: Write test — entitlement revoke (ไม่ revoke ระหว่าง active attempt)**

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/admin-results.test.ts
  ```
  Expected: PASS: revoke entitlement; active attempt ถูก reject revoke; audit log created

- [ ] **Step 5: Playwright — Admin Attempts list**

  GET `/api/webb/admin/attempts`; expected 200; ยืนยัน Attempt rows ตรงกับ DB

- [ ] **Step 6: Commit**

  ```bash
  git add tests/webb/admin-results.test.ts
  git commit -m "feat(webb): verified admin results approvals entitlements attempts"
  ```

---

## Task 11: Home settings, social settings, public pages (ADM-23, STD-02 — public)

**Files:**
- Read: `src/app/api/webb/home-settings/route.ts`
- Read: `src/app/api/webb/social-settings/route.ts`
- Read: `src/components/webb/WebBHome.tsx`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: persisted home-settings + social-settings จาก DB
- Produces: public home page ที่ bind published catalog; unconfigured state แสดงได้ถูกต้อง; social links validate HTTPS

- [ ] **Step 1: Playwright (anonymous) — GET `/api/webb/home-settings`**

  expected 200; ถ้า DB row ว่าง ยืนยัน response เป็น default/empty ไม่ใช่ mock content

- [ ] **Step 2: Playwright (anonymous) — Browse `/webb`**

  navigate `/webb`; ยืนยัน home page renders; ไม่มี static fixture content ใน visible areas เมื่อ DB ว่าง

- [ ] **Step 3: Playwright — Admin save home settings**

  PATCH home-settings ด้วย valid values; GET public home-settings; ยืนยัน values ตรงกัน

- [ ] **Step 4: ยืนยัน social-settings HTTPS validation**

  PATCH social-settings ด้วย `http://` link; expected 400; PATCH ด้วย `https://` link; expected 200

- [ ] **Step 5: Commit**

  ```bash
  git commit -m "feat(webb): verified home-settings social-settings public binding"
  ```

---

## Task 12: Security, IDOR, replay, audit checks

**Files:**
- Test: `tests/webb/security.test.ts`
- Evidence: append to `WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md`

**Interfaces:**
- Consumes: Student A, Student B, Admin identities จาก Tasks 1–5
- Produces: verified cross-student IDOR rejection; replay protection; demo payment replay rejection; audit trail ใน `webb_audit_logs`

- [ ] **Step 1: Write test — Student A ไม่เห็น Attempt/Result ของ Student B**

  GET `/api/webb/exam/attempts/[B-attempt-id]` ด้วย Student A session; expected 403 หรือ 404

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 node --test tests/webb/security.test.ts
  ```
  Expected: PASS

- [ ] **Step 2: Write test — demo payment replay ไม่สร้าง duplicate entitlement**

  POST `/api/webb/orders/[id]/pay` สองครั้ง; expected entitlement count = 1

- [ ] **Step 3: Write test — anonymous ถูก reject ทุก authenticated endpoint**

  GET admin endpoints list โดยไม่มี session; expected ทุก endpoint ส่ง 401 ไม่มี data leak

- [ ] **Step 4: ยืนยัน audit log บัน Payment และ Result publication**

  ```sql
  SELECT action, COUNT(*) FROM webb_audit_logs
  WHERE action IN ('PAYMENT_CONFIRMED', 'RESULT_PUBLISHED')
  GROUP BY action;
  ```
  Expected: row มีอยู่สำหรับ action ที่ทำใน Tasks ก่อนหน้า

- [ ] **Step 5: Playwright — ตรวจ 401 probe สำหรับ admin endpoints**

  Anonymous GET admin endpoints list; expected ทุก endpoint ส่ง 401

- [ ] **Step 6: Commit**

  ```bash
  git add tests/webb/security.test.ts
  git commit -m "feat(webb): verified IDOR replay audit security checks"
  ```

---

## Task 13: Full 107-row evidence compilation และปิด Formal Runtime

**Files:**
- Modify: `docs/sdlc/03-development/WEBB_CLOSEOUT_EVIDENCE_2026-11-04.md` (append final matrix)
- Modify: `docs/sdlc/03-development/WEBB_0_TO_100_TRACKER.md` (อัปเดต score)
- Modify: `docs/superpowers/plans/แผนหลักปิดงาน.md` (อัปเดต phase table)

**Interfaces:**
- Consumes: หลักฐานจาก Task 0–12 ทุก Task
- Produces: 107/107 Formal Runtime evidence; Tracker score อัปเดต; แผนหลักฯ phase = DONE

- [ ] **Step 1: รัน full source test suite ครั้งสุดท้าย**

  ```bash
  WEBB_RUN_LOCAL_DB_TESTS=1 bash scripts/test-webb.sh
  ```
  Expected: 435+ PASS, 0 FAIL

- [ ] **Step 2: รัน TypeScript ครั้งสุดท้าย**

  ```bash
  npx tsc --noEmit --incremental false
  ```
  Expected: 0 errors

- [ ] **Step 3: รัน Playwright ครั้งสุดท้าย**

  ```bash
  npx playwright test --config=playwright.config.ts
  ```
  Expected: ≥46 PASS, 0 FAIL (เดิม 38 PASS / 8 SKIP; skip ที่ผ่าน Tasks 1–12 ควรเป็น PASS ตอนนี้)

- [ ] **Step 4: สร้าง production build**

  ```bash
  npm run build
  ```
  Expected: 0 errors, all 88 static pages included

- [ ] **Step 5: อัปเดต 107-row capability matrix**

  เปิด `WEBB_SCREEN_API_CLOSURE.md`; อัปเดต Browser column ของแต่ละ row ที่มีหลักฐานใหม่; ใช้ `BROWSER_VERIFIED` สำหรับ row ที่มี Playwright + DB readback evidence

- [ ] **Step 6: อัปเดต Tracker**

  เปิด `WEBB_0_TO_100_TRACKER.md`; ปรับ Formal Runtime score จาก 0/107 เป็น X/107 ตามจำนวน row ที่มีหลักฐานจริง

- [ ] **Step 7: อัปเดต แผนหลักปิดงาน.md**

  อัปเดต Phase table: P4→DONE; P5→DONE; P6→DONE; P7→DONE ตามหลักฐานที่ผ่าน

- [ ] **Step 8: Final commit**

  ```bash
  git add docs/sdlc/03-development/ docs/superpowers/plans/
  git diff --check
  git commit -m "chore(webb): final closeout evidence 107/107"
  ```

---

## Completion Criteria

แผนนี้ถือว่าปิดงานสมบูรณ์เมื่อ:

| เกณฑ์ | วิธีตรวจ | หลักฐาน |
|---|---|---|
| Formal Runtime = 107/107 | ตรวจ 107-row matrix ใน `WEBB_SCREEN_API_CLOSURE.md` | แต่ละ row มี Browser + DB evidence |
| Source tests ≥ 435 PASS | `bash scripts/test-webb.sh` | pass/fail/skip count |
| Playwright 0 FAIL | `npx playwright test` | test run output |
| TypeScript 0 errors | `npx tsc --noEmit --incremental false` | compiler output |
| Production build | `npm run build` | 0 errors, 88 pages |
| ไม่มี fixture/mock data ใน Live outputs | ตรวจ CSV/API responses | ไม่มี "ตัวอย่าง" label ใน export |
| Audit log ครอบ payment + publication | DB query | rows ใน `webb_audit_logs` |

> แผนนี้ **supersedes** แผนเก่าทุกฉบับที่ระบุ port 3013, disposable container, หรือ source-only sequencing

## หมายเหตุสำหรับ Agent ที่นำแผนนี้ไปใช้

1. **Environment:** Dev App `http://127.0.0.1:3003` + PostgreSQL local `127.0.0.1:5432`; ไม่สร้าง container/volume ใหม่
2. **Write tests:** ใช้ isolated DB `studyunith_webb_closeout_YYYYMMDD` หรือ ROLLBACK transaction; ไม่เขียน production DB
3. **Credentials:** อ่านจาก `.env.e2e.local` (ignored); ไม่ commit; ถ้าไม่มีให้หยุดและขอ owner ก่อน Task ที่ต้องการ authenticated session
4. **UI changes:** ห้ามเด็ดขาด เว้นแต่ owner approve ระบุ screen ชัดเจน
5. **Paysoo:** ไม่ implement จนกว่าจะได้ credentials + contract จาก owner; Payment Simulator เท่านั้น
6. **graphify:** รัน `graphify update .` หลังแก้ code ทุกครั้ง
7. **Next.js docs:** อ่าน `node_modules/next/dist/docs/` guide ที่เกี่ยวข้องก่อนแก้ Next.js code
