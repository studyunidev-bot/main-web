# ผลตรวจพฤติกรรม WebB บน Production · 16 ธันวาคม 2026

**ผลตรวจรับ · ยังไม่ผ่าน** Playwright ยืนยันว่าหน้าแรกบน Prod ยังแสดงขั้นตอน “ชำระผ่าน QR Payment” ส่วน Dev และ Local Start แสดง “ชำระเงินจำลอง (Demo)” พร้อมข้อความว่าไม่มีการตัดเงินจริง โค้ดที่แก้มีอยู่ใน `main` รุ่น `5cb63b9` งาน Production ของรุ่นนี้หยุดที่การตรวจ Required reviewer ก่อนส่ง artifact ไป VPS

**เกณฑ์ปัจจุบัน** ตามที่เจ้าของระบบยืนยันวันที่ 16 ธันวาคม ให้เทียบพฤติกรรมและหน้าจอที่แก้แล้วใน `npm run dev` รวมถึงการชำระ Demo ทุกสภาพแวดล้อม ราคา จำนวนชุด จำนวนข้อ เวลา และเนื้อหา PDF ตรวจเทียบกับ API และข้อมูลที่สภาพแวดล้อมนั้นใช้งาน ผลในรายงานฉบับนี้ใช้เกณฑ์ดังกล่าวแทนการเทียบค่าข้อมูล Prod กับ Dev แบบตรงตัว [แผนตรวจ Dev → Local Start → Prod](WEBB_DEV_START_PROD_PARITY_PLAN_2026-12-15.md)

## รุ่นที่ปล่อยและสาเหตุที่ลูกค้ายังเห็นหน้าเดิม

| รายการ | ผลยืนยัน | หลักฐาน |
| --- | --- | --- |
| รุ่นที่มีตัวแก้ | `5cb63b9` ปรับข้อความ Demo ใน `src/components/webb/WebBHome.tsx` นี่คือไฟล์ใน `src/` รายการเดียวที่ต่างจาก `71d9c00` เมื่อเทียบ commit ทั้งคู่ | [ตัวแก้ที่อยู่ใน GitHub](https://github.com/studyunidev-bot/main-web/commit/5cb63b982d5a5666391a8b3f3a20066ae2fe0541) |
| CI และ Staging | CI ของ `5cb63b9` ผ่านการตรวจ WebA/WebB, TypeScript, migration ใน CI, Linux production build และ artifact smoke test งาน Staging สำเร็จวันที่ 16 ธันวาคม เวลา 11.37 น. | [GitHub Actions run](https://github.com/studyunidev-bot/main-web/actions/runs/49719242613) · [Staging job](https://github.com/studyunidev-bot/main-web/actions/runs/49719242613/job/153159697722) |
| Production | ขั้น `Require an approved Production review` ล้มเหลวด้วย `Production requires at least one GitHub environment reviewer.` ขั้นดาวน์โหลด artifact และส่งผ่าน SSH ถูกข้าม API GitHub ยืนยันว่า Environment มี `branch_policy` และไม่มี `required_reviewers` บัญชีที่เชื่อมต่อมีสิทธิ์ push และไม่มีสิทธิ์ Admin ของ repository | [Production job](https://github.com/studyunidev-bot/main-web/actions/runs/49719242613/job/153160038758) · [GitHub Environments](https://github.com/studyunidev-bot/main-web/settings/environments) |
| รุ่นที่โดเมนจริงเสิร์ฟ | งาน Production ที่สำเร็จล่าสุดใน GitHub เป็น `71d9c00` วันที่ 14 ธันวาคม เวลา 19.52 น. ไฟล์ CSS/JS ทั้ง 16 รายการบน `/webb` มี fingerprint เดียวกับรอบวันที่ 15 ธันวาคม และข้อความ QR เดิมยังทำซ้ำได้ทั้ง HTTP และ Browser การอ่าน `current/REVISION` และ migration status บน VPS ยังเปิดอยู่ | [Production job ที่สำเร็จล่าสุด](https://github.com/studyunidev-bot/main-web/actions/runs/49289809226/job/151656236850) |

## ผลทดสอบซ้ำทั้งสามสภาพแวดล้อม

ตรวจ Chromium ที่ 1440px และ 402px สำหรับข้อมูลจริง ใช้ 390px เพิ่มตามขนาดที่ชุดทดสอบเมนูมือถือและ Catalog เดิมกำหนด เป้าหมายคือ `npm run dev` ที่ `localhost:3001`, `npm run start` ที่ `127.0.0.1:3048` บนฐาน UAT แยก และ Production ที่ `https://www.studyunith.com` ตัว Local Start ที่ใช้คือ build `83894ec` ซึ่ง `src`, Prisma, ไฟล์ public, dependencies และ Next config ตรงกับ `5cb63b9` ผล Local Start รอบนี้จึงตรวจพฤติกรรมจากซอร์สเดียวกันได้

| พฤติกรรมที่ตรวจ | Dev | Local Start | Prod |
| --- | --- | --- | --- |
| หน้าแรกระบุ Demo และไม่มีการตัดเงินจริง | PASS | PASS | **FAIL** เห็นข้อความ QR เดิม |
| คลิกหัวข้อการ์ดเงื่อนไขแล้วเนื้อหายังแสดง | PASS | PASS | PASS |
| เมนูมือถือเปิดเต็มจอใต้ header และ Escape ปิดพร้อมคืน focus | PASS | PASS | PASS |
| กด Enter เปิดกลุ่มวิชาย่อย TPAT และชุดปิดขายกดไม่ได้ ใช้ fixture เดียวกันใน Browser | PASS | PASS | PASS |
| การเลือกรายการและคำนวณยอดจากชุดที่ซื้อได้เท่านั้น ใช้ fixture เดียวกันใน Browser | PASS | PASS | PASS |
| TGAT ที่เปิดขายแสดงราคาตรง API ของตัวเอง กดสมัครสอบจาก Guest แล้วเปิดหน้าสมัครพร้อม `setId` เดิม | PASS | PASS | PASS |
| TPAT ที่ API ระบุว่าปิดขายมีปุ่มสมัครสอบที่กดไม่ได้ | PASS | PASS | PASS |
| Trial แสดงจำนวนข้อรวมและเวลาตรง API ของตัวเอง เดสก์ท็อปเปิดคำเตือนก่อนสอบ มือถือมีคำเตือนเพิ่ม และกดย้อนกลับได้ | PASS | PASS | PASS |

ห้าแถวแรกใช้ชุดทดสอบ Playwright เดียวกัน Dev ผ่าน 5/5, Local Start ผ่าน 5/5 และ Prod ผ่าน 4/5 สามแถวท้ายใช้ API จริงและผ่านทั้งสองขนาดจอในทุกสภาพแวดล้อม รวม 18/18 จุดตรวจ Browser บล็อกเมธอดเขียนและไม่พบการพยายามส่งคำขอเขียนในสามแถวนี้ การทดสอบครั้งแรกเคยคาดว่า TGAT ต้องพิมพ์เวลาที่หัวข้อพาร์ท แต่ Dev เองใช้หัวข้อนี้แสดงชื่อชุด จึงแก้ตัวตรวจให้ยึดตำแหน่งและพฤติกรรมที่ใช้จริง

## สถานะเคสที่เหลือบน Prod

| เคส | พฤติกรรมที่ยืนยันได้ | พฤติกรรมที่ยังต้องยืนยัน |
| --- | --- | --- |
| WEBB-PAR-01 · Guest | Public HTTP 17/17 และ Browser 22/22 ตอบ 200 ที่ขนาดจอที่ตรวจ ไม่พบการล้นแนวนอน Canonical `www`, WebA redirect พร้อม query string และ WebP ทั้ง 12 เปิดได้ Guest ขอ Ranking แล้วเห็นหน้าลงชื่อ | **FAIL** ข้อความ Demo บนหน้าแรกตามตาราง |
| WEBB-PAR-02 · Catalog | Catalog ทั้งสี่หมวดเปิดได้ ตัวเลือกชุด TPAT/NETSAT บนมือถือเปิดได้ และตรวจจาก API จริงแล้วว่าปุ่มของชุดเปิดขาย/ปิดขายทำงานตามข้อมูลที่ได้รับ | **BLOCKED** รอบ Admin Save → Publish → Public และการอ่านกลับจากฐาน Prod |
| WEBB-PAR-03 · Demo และสิทธิ์สอบ | Settings ระบุ Demo และไม่ตัดเงินจริง Orders มีรายการ `Payment Simulator (Demo)` สำเร็จ 4 รายการ Finance API ส่งยอด Demo แยก 800 บาทในช่วง 1–16 ธันวาคม | **FAIL ที่พบเพิ่มเติม** หน้า Finance ของบัญชี `webb-admin` ยังแสดง `—` และไม่แสดงข้อความแยกยอด Demo หลังโหลดซ้ำ **BLOCKED** Student Checkout/ประวัติ/สิทธิ์หลังชำระ ผล `failed`, `cancelled`, `timeout`, การยืนยันซ้ำ และ audit ครบทุกผล ยังไม่มีผลเทียบ Finance ด้วยบัญชีและสิทธิ์ชุดเดียวกันบนทั้งสามสภาพแวดล้อม |
| WEBB-PAR-04 · Trial, ห้องสอบจริง และ Preview | Guest เปิดกติกาและคำเตือนได้ PDF worker ตอบ 200 และ Admin เปิด Artifact API ของ Version ที่ใช้งานบน Prod ได้ครบ 6 ไฟล์ ข้อสอบจริง 24/41/23 หน้า และ Trial 1/2/1 หน้า การขอ Trial artifact โดยไม่มี Attempt ตอบ 401 | **BLOCKED** ห้องสอบจริง, Guest resume/ownership/หมดเวลา, Structured, เลื่อน PDF ข้ามพาร์ทและกระดาษคำตอบ, สถานะโหลด/ไฟล์เสีย, request ซ้ำ และ Preview ทั้งชุดโดยตรวจว่า Student Attempt ไม่เพิ่ม |
| WEBB-PAR-05 · ผลสอบ Ranking เฉลย | Guest ถูกขอให้ลงชื่อเมื่อเข้า Ranking และถูกปฏิเสธจาก API ที่ต้องมี Student session หน้า Admin Results และตัวกรองเปิดได้ | **BLOCKED** ใช้ Student session อ่านผลหลัง reload, Ranking privacy, เฉลย PDF/วิดีโอ และแยกสิทธิ์ของคนละเจ้าของ |
| WEBB-PAR-06 · Admin | Guest ถูก redirect บน Admin 12 เส้นทาง API ที่มีการตรวจ session ตอบ 401 ใน 17 จุดตรวจ บัญชี `webb-admin` เปิด Dashboard, Members, Catalog, Trial, Settings, Orders และ Results ได้ | **FAIL ที่พบเพิ่มเติม** หน้า Audit ของบัญชีนี้ไม่แสดงรายการหรือสถานะว่าง แม้ API ตอบ `ok:true` การเทียบสิทธิ์ข้ามสภาพแวดล้อมยังเปิดอยู่ **BLOCKED** Admins/Approvals ด้วยบัญชีที่มีสิทธิ์ การค้นหา/แบ่งหน้า CSV, error state และ Save → Reload → Publish บน Prod |

รอบนี้มี session Admin บน Prod ส่วน Student session ตอบ `Authentication required` จึงตรวจได้ถึงขอบเขต Guest และ Admin ตามตาราง ไม่มี Order, Attempt หรือ Preview round ใหม่บน Prod ผลผ่าน 28 เคสบน Local Start ครอบคลุม Checkout Demo ทั้งสี่ผล การเลื่อนข้ามพาร์ท การเผยแพร่ผล และพฤติกรรมอื่นตามแผน ผลนี้ยืนยันการทำงานบน Local [ผลตรวจ Local Start รอบก่อน](WEBB_PHASE3_PROD_PARITY_2026-12-15.md)

## สิ่งที่ต้องผ่านก่อนตรวจรับ

1. ผู้ดูแล GitHub repository ตั้ง Required reviewers ให้ `vps-production` แล้วอนุมัติงาน Production ของรุ่นที่ผ่าน Staging ตรวจ `current/REVISION` และ smoke test บนโดเมนจริง
2. รันชุด Public เดิมที่ตกบน Prod ซ้ำทั้ง Desktop และ Mobile โดยใช้ข้อมูลจริงของ Prod พร้อมตรวจคำเตือนและเส้นทางสมัครสอบที่ผ่านแล้วอีกครั้ง
3. ปิดเคส Student, Guest และ Admin ที่ยังต้องใช้ session สิทธิ์ หรือรายการทดสอบที่ได้รับอนุญาต ใช้ API ของสภาพแวดล้อมนั้นเป็นหลักในการยืนยันราคา เวลา สถานะ สิทธิ์ รูปภาพ และ Version ตรวจ Finance/Audit ด้วย role เดียวกันก่อนระบุว่าย้อนกลับเฉพาะ Prod

## หลักฐานใน workspace

- `test-results/webb-behavior-2026-12-16/` มีผลตรวจ Guest จากข้อมูลจริงทั้งสามสภาพแวดล้อม และภาพ Playwright จุดที่ข้อความ Demo บน Prod ตก
- `test-results/webb-prod-verification-2026-12-16/` มี HTTP audit, ผล Browser และภาพหน้า Public ของ Dev/Prod รวม `paid-manifest-summary.json` ที่ใช้จับคู่ไฟล์จริง
- ข้อมูลจากรอบเดิมแสดงว่าราคาและเวลาของ TGAT, จำนวนชุดใน Catalog และไฟล์ TGAT1 ต่างกันตามระเบียนของแต่ละฝั่ง Prod Trial TGAT3 มีชื่อเอกสารใน PDF viewer เป็น TGAT1 ควรตรวจชื่อกับผู้ดูแลเนื้อหา การตรวจ Artifact API ยืนยันว่าเปิดไฟล์ได้ และการทดสอบห้องสอบที่ใช้ไฟล์ดังกล่าวยังเปิดอยู่
