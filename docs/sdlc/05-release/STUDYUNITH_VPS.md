# เตรียมสลับระบบ StudyUnith บน VPS

ย้าย `studyunith.com` และ `www.studyunith.com` ไปยังแอปรวม WebA + WebB โดยเก็บฐาน `gatpat_prod` และโปรเซสเดิมสำหรับสลับกลับ สร้างฐานรวมใหม่จากสำเนา WebA ล่าสุด และให้ WebB เริ่มจากข้อมูลธุรกิจว่าง เจ้าของระบบเป็นผู้รันคำสั่งบน VPS และแก้ DNS ส่วนวันสำรองข้อมูลล่าสุดและช่วงหยุดรับงานเขียนยังรอการยืนยัน

ซ้อมติดตั้ง ย้ายฐาน และทดสอบ HTTPS บน staging `127.0.0.1:3101` ขณะ WebA เดิมยังเปิดอยู่ เมื่อถึงช่วงที่อนุมัติ ให้ทำข้อ 3 ซ้ำจาก dump ล่าสุดโดยใช้ชื่อฐานรวมจริงที่ยังไม่มี ตั้งฐานนี้ใน `/etc/studyunith/production/app.env` แล้วเริ่มหรือรีสตาร์ต `studyunith-production.service` ตามข้อ 7 เพื่อทดสอบ Production บน `127.0.0.1:3102` ก่อนทำข้อ 5

## 1. ตรวจสภาพเดิมก่อนเตรียม release

- VPS ใช้ Ubuntu x86_64 และ API เดิมใช้ Node.js `22.14.0` เตรียม Node.js `22.24.0` สำหรับแอปรวมใน path แยก เช่น `/opt/studyunith/node-v22.24.0-linux-x64/` CI ใช้รุ่นนี้สำหรับ build และ smoke test ตรวจ checksum ของ Linux x64 distribution ก่อนติดตั้ง แล้วตรวจ `uname -m` และเวอร์ชันจาก executable ที่แอปใหม่จะใช้ คง interpreter ของโปรเซส API เดิมไว้ ตรวจพอร์ตด้วย `sudo ss -ltnp` และโปรเซสด้วย `pm2 list` ให้ `demo-app-register-gat-pat-api` ใช้พอร์ต `3000` ต่อไป ตรวจพอร์ต `3101` ของ staging และยืนยันว่าพอร์ต `3102` พร้อมสำหรับ Production [Node.js 22.24.0 LTS](https://nodejs.org/en/blog/release/v22.24.0)
- บันทึกปลายทาง WebA หน้าเว็บเดิมและค่าที่ต้องใช้เพื่อย้อนกลับแยกจากโปรเซส API ตรวจ `sudo nginx -t` และ `sudo nginx -T` ใน VPS เพื่อเก็บค่าปัจจุบันไว้ในที่ปลอดภัย `api.studyunith.com` มีประกาศซ้ำอยู่เดิม ให้คงการตั้งค่า API ทั้งหมดไว้ และคง vhost, TLS และการควบคุมสิทธิ์ของ `video.studyunith.com` ที่ใช้ `/var/www/videos`
- บันทึกค่า DNS เดิมและ TTL ของ `@` กับ `www` จาก Hostinger ตรวจว่าค่าปลายทางของ `api` และ `video` เป็นอิสระจาก `@`/`www` ถ้าอ้างปลายทางเหล่านี้ผ่าน CNAME ให้หยุดก่อนสลับและตรวจผลกระทบกับเจ้าของระบบ
- ตรวจพื้นที่ดิสก์สำหรับฐานเดิม ฐานซ้อม ฐานรวม release และไฟล์อัปโหลด ตรวจ RAM กับ CPU ระหว่างทดสอบค้นหา WebA เปิด PDF ของ WebB และเล่นวิดีโอเดิมพร้อมกันบน staging เตรียม runtime และพื้นที่เก็บไฟล์แยกตามข้อ 7

## 2. ตรวจ CI และติดตั้ง artifact

`StudyUnith CI` รัน TypeScript, ชุดทดสอบ WebA/WebB, migration บน PostgreSQL 16 ชั่วคราว และ smoke test ของ standalone ใช้ workflow ตามข้อ 7 เพื่อส่งชุดที่ CI สร้างไป staging และเลื่อนชุดเดียวกันไป Production หลังอนุมัติ บันทึก commit SHA และ CI Run ID สำหรับตรวจรับและย้อนกลับ ส่วนการย้ายฐานใช้ source checkout ที่ SHA เดียวกัน

## 3. ย้ายข้อมูลไปฐาน PostgreSQL ใหม่

1. ซ้อมจาก dump ที่กู้ลงฐานแยกก่อน จับเวลาสำรองและกู้คืนเพื่อกำหนดช่วงหยุดเขียน ระหว่างสลับจริง ให้หยุดงานเขียน WebA เดิมตามเวลาที่อนุมัติ ตรวจหน้าเว็บเดิม ผู้เรียก `api.studyunith.com` โดยตรง และงานเบื้องหลัง ถ้ายังหยุดตัวเขียนไม่ได้หรือมีผู้ใช้ API เดิมที่ต้องเห็นรายการใหม่ ให้ตกลงวิธีรองรับก่อนสลับ รอรายการที่กำลังทำอยู่เสร็จก่อนทำ PostgreSQL custom dump ล่าสุดของ `gatpat_prod` และสำรองไฟล์อัปโหลด เก็บชุดสำรองพร้อม checksum ในที่เก็บจำกัดสิทธิ์นอก VPS ตรวจ `pg_restore --list` แล้วทดสอบกู้ให้สำเร็จลงฐานสำเนาชื่อใหม่ ระหว่าง DNS ทยอยเปลี่ยน ให้จุดรับงานเขียนเดิมอยู่ในโหมดหยุดเขียนต่อ เพื่อให้ข้อมูลใหม่เข้าฐานรวมทางเดียว
2. เตรียม source checkout ของ SHA เดียวกับ artifact ล่วงหน้า ให้ session สำหรับย้ายฐานใช้ Node.js `22.24.0` ตรวจ `node --version` แล้วรัน `npm ci --include=dev` บนเครื่องผู้ดูแลก่อนช่วงหยุดเขียน และใช้ SSH tunnel ไป PostgreSQL หากรันจากเครื่องผู้ดูแล เตรียมไฟล์ `migrate.env` สิทธิ์ `0600` นอก checkout ในโฟลเดอร์ส่วนตัวของผู้ดูแล ตั้ง `GATPATA_LEGACY_DATABASE_URL` เป็นฐานสำเนาที่กู้จาก dump, `GATPATA_TARGET_DATABASE_URL` เป็นชื่อฐานรวมใหม่ที่ยังไม่มี และ `DATABASE_URL` สำหรับ CLI เป็นฐานรวมเดียวกัน บัญชีขั้นนี้ต้องสร้างฐานได้และเชื่อมต่อฐาน `postgres` ได้
3. รันคำสั่งจาก source checkout โดยตั้ง `migration_env` ให้ชี้ไฟล์ที่เตรียมไว้ สคริปต์อ่านฐานสำเนาแบบ read-only สร้างฐานเป้าหมายใหม่ ย้าย WebA และรัน migrations ที่เหลือ สคริปต์ปฏิเสธ `gatpat_prod` และฐานที่มีอยู่แล้วเมื่อระบุเป็นปลายทาง

   ```bash
   migration_env="$HOME/.config/studyunith/migrate.env"
   node --env-file="$migration_env" scripts/migrate-gatpat-snapshot.mjs
   node --env-file="$migration_env" node_modules/prisma/build/index.js migrate status
   ```

4. ตรวจผลเทียบจำนวนและ ID ของตาราง WebA ทั้ง 10 ตารางจากสคริปต์ เทียบความสัมพันธ์ของนักเรียน ใบสมัคร คะแนน และเช็กอินกับฐานสำเนา ตรวจปี พ.ศ. และบันทึกจำนวนเช็กอินซ้ำที่ถูกเปลี่ยนสถานะตาม migration ยืนยันว่าตารางธุรกิจของ WebB เช่น สินค้า ชุดสอบ คำสั่งซื้อ และประวัติทำข้อสอบเริ่มต้นว่าง จากนั้นจัดสิทธิ์ runtime ให้เข้าถึงฐานรวมตามที่ต้องใช้ ถ้าผลต่างจากที่คาด ให้หยุดก่อนเปิดรับข้อมูลบนฐานใหม่
5. คงแบนเนอร์และคลังไฟล์นำเข้าไว้นอก release ใน `migrate.env` ตั้ง `GATPATA_LEGACY_BANNERS_DIR` เป็นโฟลเดอร์จาก backup และ `GATPATA_UPLOAD_DIR` เป็นปลายทางบนเครื่องที่รันคำสั่ง แล้วรัน `node --env-file="$migration_env" scripts/migrate-gatpat-banners.mjs` จาก checkout เดิม สคริปต์เก็บไฟล์แบนเนอร์ใต้ `legacy/` และตรวจ checksum เมื่อพบไฟล์ชื่อเดิม รอบซ้อมใช้โฟลเดอร์ถาวรของ staging รอบย้ายจริงใช้ไฟล์จาก backup ล่าสุดและโฟลเดอร์ถาวรของ Production ตรวจ checksum หลังคัดลอกทั้งแบนเนอร์และคลังนำเข้า แล้วทดสอบว่าแอปอ่านไฟล์เดิมได้

## 4. เริ่มแอปใหม่และทดสอบ HTTPS ก่อนเปลี่ยน DNS

เตรียม `/etc/studyunith/production/app.env` สิทธิ์ `0600` สำหรับ systemd กำหนด `DATABASE_URL` ของฐานรวม, `NEXTAUTH_URL=https://www.studyunith.com`, `NEXT_PUBLIC_SITE_URL=https://www.studyunith.com`, `GATPATA_LEGACY_HOSTS=studyunith.com,www.studyunith.com` และ secret ของ `NEXTAUTH_SECRET`, `PORTAL_SESSION_SECRET`, `WEBB_STUDENT_SESSION_SECRET` ชี้ `GATPATA_UPLOAD_DIR`, `GATPATA_IMPORT_DIR`, `WEBB_UAT_ARTIFACTS_DIR`, `WEBB_UAT_SOLUTION_ARTIFACTS_DIR` และ `WEBB_SOLUTION_VIDEO_DIR` ไปยังที่เก็บถาวรของ Production PDF ใช้ตัวแปร `WEBB_UAT_*_DIR` ตามชื่อที่ runtime รองรับ ตั้ง `WEBB_GLOBAL_SALES_OPEN=false`, `WEBB_PAYMENT_SIMULATOR_ENABLED=false` และ `WEBB_UAT_MODE=false`

### ชำระเงิน Demo สำหรับนำเสนอ Payso

WebB ใช้การชำระเงินจำลองโดยค่าเริ่มต้นทั้ง Local และ Production ผู้เรียนทุกบัญชีที่เข้าสู่ระบบซื้อสินค้าและแพ็กเกจที่พร้อมขายได้ตามสถานะในคลังข้อสอบ โหมด Demo ใช้สถานะรายชุดโดยตรงและข้ามค่าปิดการขายรวมเดิม คำสั่งซื้อและสิทธิ์สอบบันทึกในฐานข้อมูลเดิม รายการจำลองมีป้าย Demo และแยกจากยอดรายรับจริง

เมื่อจบการนำเสนอ หากต้องการปิด Demo ให้ตั้ง `WEBB_PUBLIC_PAYMENT_DEMO_ENABLED=false` ใน `/etc/studyunith/production/app.env` แล้วรีสตาร์ต `studyunith-production.service` การเชื่อม Payso ต้องทำแยกต่างหาก คำสั่งซื้อและสิทธิ์ที่บันทึกไว้ยังอยู่เพื่อให้เจ้าของระบบจัดการก่อนเริ่มขายจริง

ค่า `GATPATA_LEGACY_HOSTS` ใน artifact นี้ใช้ค่าเริ่มต้นสองโดเมนข้างต้น หากเปลี่ยนรายชื่อโดเมน ให้สร้าง artifact ใหม่ด้วยค่าที่ต้องการและทดสอบ redirect อีกครั้ง

เมื่อ workflow เลื่อน artifact ที่ผ่าน staging ไป Production แล้ว ให้ตรวจ systemd และ runtime ของแอปใหม่ คำสั่งนี้ใช้พอร์ต `3102` ของ Production

```bash
systemctl is-active studyunith-production.service
curl --fail --silent --show-error http://127.0.0.1:3102/api/auth/csrf >/dev/null
```

ออกหรือยืนยันใบรับรอง HTTPS ที่ครอบคลุม `studyunith.com` และ `www.studyunith.com` ก่อนเปลี่ยน `A`/`CNAME` ใช้ DNS-01 ที่ Hostinger หากยังชี้เว็บเดิม โดยเพิ่ม TXT ที่ `_acme-challenge` และ `_acme-challenge.www` ตามค่าที่ผู้ให้ใบรับรองแจ้ง และตรวจการต่ออายุ วาง vhost สำหรับสองชื่อนี้แยกจาก API และ video สำหรับช่วงตรวจ Production ก่อนเปิดจริงใช้ listener `127.0.0.1:8444` แยกจาก `8443` ของ staging

```nginx
server {
    listen 127.0.0.1:8444 ssl;
    server_name studyunith.com www.studyunith.com;
    ssl_certificate /etc/letsencrypt/live/<certificate-name>/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/<certificate-name>/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3102;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
    }
}
```

แทน `<certificate-name>` ด้วยชื่อใบรับรองจริง ตั้ง `client_max_body_size` เฉพาะ route อัปโหลดใน vhost ใหม่ให้เผื่อ multipart ตามขีดจำกัดของแอป หากใช้ค่าเริ่มต้นให้ใช้ `6m` สำหรับแบนเนอร์ WebA, `65m` สำหรับ Excel ขนาด 64 MiB, `52m` สำหรับ PDF ขนาด 50 MiB และ `101m` สำหรับ WebB video upload ซึ่งรับทีละชิ้น 95 MiB และรองรับ multipart เดิมขนาดไฟล์ 100 MiB เผื่อ `proxy_read_timeout 300s` เฉพาะ preview/apply ของ Excel และตรวจไฟล์ตัวอย่างผ่าน Nginx ก่อนเปิดใช้จริง ใช้ `sudo nginx -t && sudo systemctl reload nginx` หลังตรวจการตั้งค่าแล้ว ทดสอบ SNI, Host และใบรับรองทั้งสองชื่อจาก VPS โดยคงการตรวจ TLS ของ `curl`

```bash
(
  set -e
  for hostname in studyunith.com www.studyunith.com; do
    curl --fail --silent --show-error \
      --connect-to "$hostname:443:127.0.0.1:8444" \
      "https://$hostname/api/auth/csrf" >/dev/null
  done
)
```

ตรวจ WebA ด้วยบัญชีเดิม ค้นหา ใบสมัคร แบนเนอร์ ประวัตินำเข้า และเช็กอินด้วยข้อมูลทดสอบใน staging ตรวจ `/` ว่าแสดงตัวเลือก WebA และ WebB ทั้งสองชื่อโดเมน ตรวจว่า `/student/search` ตอบ `302` ไป `/gatpat/student/search` พร้อม query เดิม และตรวจ `/admin/manage-students?q=…`, `/login?from=/admin/upload-students` กับ `/student/exam/:id` ผ่าน host เดิม ตรวจ `/webb` และ `/webb/products` ว่าเปิดได้กับฐานเริ่มต้น งานทดสอบที่มีการเขียนให้ทำบนฐานซ้อมแยก ตรวจ API พอร์ต 3000 สิทธิ์เข้าถึงวิดีโอ และการเล่นวิดีโอเดิมบน `mocktgat04.studyunith.com` เทียบกับก่อนเริ่มงาน

## 5. เปิดรับ traffic แล้วตรวจรับ

1. หลังอนุมัติช่วงหยุดงานเขียนและตรวจข้อมูลปลายทาง ให้นำ vhost ของ `studyunith.com` กับ `www.studyunith.com` ไปผูกกับ public HTTPS ตาม listener ของ VPS ให้ `www` proxy ไปยัง `127.0.0.1:3102` และให้ HTTP ของสองชื่อนี้ไป HTTPS ใน vhost HTTPS ของ apex ให้ลิงก์ค้นหาเดิมไปยังหน้าค้นหาบน `www` โดยตรง ส่วนเส้นทางอื่นใช้ canonical HTTPS ตามตัวอย่างด้านล่าง จำกัดการเข้าถึงแอปใหม่ให้เฉพาะ IP ผู้ตรวจรับในช่วงนี้ ตรวจ `nginx -t` แล้ว reload และทดสอบจาก IP ที่อนุญาตกับ IP ทั่วไป ก่อนเปลี่ยน DNS ใช้ `curl --resolve` ชี้ทั้งสองชื่อไป IP จริงของ VPS ยืนยัน TLS หน้าแรก และ `302` ของ `/student/search?source=bookmark` พร้อม query เดิม ตรวจเส้นทาง `api.studyunith.com` และ `video.studyunith.com` เทียบกับผลก่อนเริ่มงาน

   ```nginx
   location = /student/search {
       return 302 https://www.studyunith.com/gatpat/student/search$is_args$args;
   }

   location / {
       return 308 https://www.studyunith.com$request_uri;
   }
   ```

2. ใน Hostinger zone `studyunith.com` เปลี่ยนเฉพาะ `@` ให้ `A` ชี้ IPv4 จริงของ VPS และ `www` ให้ `CNAME` ชี้ `studyunith.com` หรือคง `A` ที่ชี้ VPS เดียวกัน ใช้ `AAAA` เฉพาะที่ VPS รับ IPv6 และตรวจ HTTPS แล้ว ตรวจ DNS และ HTTPS จากภายนอก เปิดการเข้าถึงสำหรับผู้ใช้ทั่วไปเมื่อเจ้าของระบบตรวจรับผ่าน คงการหยุดเขียนฝั่งเดิมระหว่างและหลังสลับ
3. WebB ใช้ WebA Super Admin ที่ได้รับมอบหมายกด **เริ่มต้น WebB Admin** ครั้งเดียวจาก `/webb/admin/dashboard` แล้วสร้างบัญชีจริงแยกตามบทบาท เปิด exam sweep worker ด้วยบัญชี Production ก่อนเปิดสอบจริง โดยใช้ `WEBB_APP_URL=http://127.0.0.1:3102` และ `WEBB_EXAM_SWEEP_TOKEN` เดียวกับแอป และตรวจว่า worker เริ่มอัตโนมัติ ทดสอบ Feedback และลืมรหัสผ่านกับบัญชีผู้ส่ง Resend และอีเมลฝ่ายสนับสนุนที่อนุมัติ การเปิดขาย WebB รอช่องทางชำระเงินจริงที่ผ่านการทดสอบ

## 6. สลับกลับและอัปเดตครั้งถัดไป

- ก่อนเปิดรับงานเขียน หากตรวจรับไม่ผ่าน ให้คืน vhost และปลายทางเว็บเดิม รวมถึง `@`/`www` ตามข้อมูลก่อนเปลี่ยน ถ้ามีการแก้ DNS ให้เผื่อเวลา cache ตาม TTL เว็บเดิมใช้ฐาน `gatpat_prod` และโปรเซสเดิมที่เก็บไว้ หากฐานใหม่รับงานเขียนแล้ว ให้หยุดงานเขียน สำรองทั้งสองฐาน และกระทบยอดข้อมูลก่อนย้อนกลับ
- เมื่อฐานรวมตั้งต้นเสร็จแล้ว ใช้ `npm run db:migrate` สำหรับ release ถัดไปจาก source checkout ของ SHA เดียวกับ artifact พร้อม Prisma CLI และ environment สำหรับฐานรวม ตรวจว่า migration ทำงานร่วมกับ release เดิมระหว่างสลับได้ หากต้องหยุดงานเขียนให้กำหนดช่วงไว้ก่อน สำรองและทดสอบกู้ฐานรวมก่อนให้ job เดียวรัน migration จากนั้นเริ่ม candidate ตรวจ smoke test และสลับ Nginx ไปยัง release ที่ผ่านการตรวจ การรัน migration และสลับ traffic ครั้งแรกอยู่กับเจ้าของระบบ

## 7. เปิด GitHub Actions สำหรับ VPS

งาน Verify ใน GitHub สร้างและทดสอบ Linux x64 standalone ด้วย PostgreSQL ชั่วคราว แล้วเก็บ archive และ SHA-256 ของ commit เดียวกัน การส่งรุ่นใช้แค่ SSH และ unpack บน VPS ไม่มี runner, Git checkout, npm install, Next.js build หรือ Prisma CLI ประจำเครื่อง กระบวนการ deploy เก็บรุ่นปัจจุบันกับรุ่นก่อนหน้า ชะลอการสลับจนตรวจ archive สำเร็จ และคืนรุ่นก่อนเมื่อเริ่มแอปหรือตรวจ HTTP ไม่ผ่าน การสลับใช้ Node process เดียวต่อสภาพแวดล้อม จึงมีช่วง restart สั้น ๆ

เตรียม `staging` ก่อนโดยใช้พอร์ต `3101` ข้าง staging แบบเดิมที่ `3100` ใช้ `production` กับพอร์ต `3102` หลังตรวจรับฐานรวมที่จะใช้จริง ทั้งสองพอร์ตต้อง bind เฉพาะ loopback ส่วน API เดิมอยู่ `3000` ให้ใช้บัญชีและ SSH key แยกกันในแต่ละสภาพแวดล้อม แล้วทำตามขั้นตอนต่อไปนี้ในฐานะเจ้าของ VPS

1. สร้าง system user `studyunith-staging` โดยให้ `/var/lib/studyunith-staging` เป็น home ที่ `root` เป็นเจ้าของ และมี `/bin/bash` เป็น login shell สำหรับ forced command สร้าง `/var/www/studyunith/managed/staging/releases` และโฟลเดอร์เก็บไฟล์ staging ที่บัญชีนี้เขียนได้ ติดตั้ง `scripts/receive-studyunith-vps-release.sh` ที่ `/usr/local/libexec/studyunith/receive-release` เป็นไฟล์ `root:root` โหมด `0755` และให้โฟลเดอร์ parent เป็นของ `root`
2. ติดตั้ง public key ใน `/var/lib/studyunith-staging/.ssh/authorized_keys` โดยให้ทั้ง `.ssh` และไฟล์เป็นของ `root` และผู้ใช้ deploy เขียนไม่ได้ ใช้บรรทัด `restrict,command="/usr/local/libexec/studyunith/receive-release staging" ssh-ed25519 <public-key>` และตรวจ SSH host key บน VPS เพื่อนำบรรทัด `known_hosts` ที่ตรงกับชื่อหรือ IP ที่ GitHub จะใช้ไปตั้งใน GitHub Secrets
3. เตรียม `/etc/studyunith/staging/app.env` เป็นไฟล์ของ `root` โหมด `0600` ชี้ `DATABASE_URL` ไปฐาน staging เท่านั้น เก็บ secret ของ staging ไว้ใน VPS และชี้โฟลเดอร์แบนเนอร์ คลังนำเข้า PDF และวิดีโอไปตำแหน่งถาวรของ staging ที่บัญชีนี้อ่านเขียนได้ หากย้ายจาก staging แบบเดิมให้คัดลอกไฟล์ในโฟลเดอร์ staging ไปตำแหน่งใหม่ เก็บข้อมูล production และไฟล์วิดีโอเดิมไว้ต่างหาก
4. ตรวจ `prisma migrate status` กับฐานเป้าหมายจาก checkout ที่ตรงกับ artifact แล้วคัดลอก `MIGRATIONS_SHA256` จาก archive ที่ผ่าน CI ไปเป็น `/etc/studyunith/staging/migrations.sha256` ให้ `root` เป็นเจ้าของและบัญชี deploy อ่านได้ Receiver จะปฏิเสธรุ่นที่มีชุด migration ต่างจากที่อนุมัติ และจะปฏิเสธการสลับถ้ารุ่นปัจจุบันใช้ชุด migration คนละชุด งานเปลี่ยน schema ใช้ขั้นตอนสำรองและ migration ในข้อ 6 โดยเจ้าของระบบต้องตรวจความเข้ากันได้ก่อนอัปเดตรุ่นและตัวตรวจชุด migration
5. สร้าง systemd unit ด้านล่างและตรวจด้วย `systemd-analyze verify` จากนั้น `systemctl daemon-reload` และ `systemctl enable studyunith-staging.service` ให้ receiver เป็นผู้เริ่ม service เมื่อมี `current` รุ่นแรก เพิ่มกฎผ่าน `visudo` เฉพาะ `studyunith-staging ALL=(root) NOPASSWD: /usr/bin/systemctl restart studyunith-staging.service, /usr/bin/systemctl stop studyunith-staging.service`

```ini
[Unit]
Description=Study Unith staging
After=network.target postgresql.service

[Service]
User=studyunith-staging
WorkingDirectory=/var/www/studyunith/managed/staging/current
EnvironmentFile=/etc/studyunith/staging/app.env
ExecStart=/usr/bin/env NODE_ENV=production HOSTNAME=127.0.0.1 PORT=3101 /opt/studyunith/node-v22.24.0-linux-x64/bin/node server.js
Restart=on-failure
RestartSec=2s
TimeoutStopSec=20s
NoNewPrivileges=true
UMask=0077

[Install]
WantedBy=multi-user.target
```

สำหรับ production ใช้โครงสร้างเดียวกันโดยแทน `staging` ด้วย `production` และเปลี่ยนพอร์ตเป็น `3102` ผูก `DATABASE_URL` กับฐานรวมใหม่ที่รับการตรวจแล้ว และใช้ key คนละชุด กำหนด `WEBB_APP_URL` ให้ worker ใช้พอร์ตของ environment ที่ถูกต้องและให้ worker ชี้ผ่าน `current` หากเปิดใช้ใน production ให้รีสตาร์ต worker ภายใต้การควบคุมของเจ้าของระบบเมื่อปล่อยรุ่นที่แก้ worker

ใน GitHub ให้สร้าง Environments `vps-staging` และ `vps-production` จำกัด deploy branch เป็น `main` ตั้ง variable `VPS_HOST` และ secrets `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS` ตาม environment เมื่อเตรียม Staging เสร็จแล้วให้ตั้ง `STUDYUNITH_STAGE_AUTO_DEPLOY=true` เพื่อให้การ push `main` เริ่ม CI และส่ง artifact ไป Staging จากนั้น Production ใช้ artifact ของ run เดียวกันเมื่อ Staging สำเร็จ

GitHub บังคับใช้กฎของ Environment ก่อนเริ่มงาน Production ถ้าต้องการให้ push `main` แล้ว deploy ต่อโดยอัตโนมัติ ให้ปิด `Required reviewers` ใน `vps-production` หากเปิด `Required reviewers` ไว้ GitHub จะรออนุมัติทั้งงานที่เริ่มจาก push และงานที่เริ่มจาก `Promote tested release to production` ถ้า CI หรือ Staging ล้มเหลว งาน Production จาก push จะไม่เริ่ม หากต้องการพัก deploy อัตโนมัติทั้งสอง environment ให้ตั้ง `STUDYUNITH_STAGE_AUTO_DEPLOY=false`

CI รัน migration บน PostgreSQL ชั่วคราวของ GitHub Actions เท่านั้น ตัวรับ release บน VPS ตรวจ checksum ของไฟล์ migration ก่อนสลับรุ่น หากชุด migration ต่างจากที่อนุมัติไว้ ตัวรับจะหยุด deploy ก่อนสลับรุ่น ให้เตรียมสำรองและดำเนิน migration ตามขั้นตอนในข้อ 6 แยกจากการ deploy อัตโนมัติ การ deploy ทั้งสอง environment ตรวจว่า commit ยังตรงกับ `main` ก่อนส่ง artifact ไป VPS

สำหรับ migration ที่เข้ากันได้กับรุ่นเดิม หลังตรวจว่าฐานลง migration ครบแล้ว ให้ผู้ดูแลบันทึก `<checksum รุ่นเดิม> <checksum รุ่นใหม่>` ใน `/etc/studyunith/<target>/migrations.transition` และตั้ง `migrations.sha256` เป็น checksum รุ่นใหม่ ให้ `root` เป็นเจ้าของทั้งสองไฟล์และบัญชี deploy อ่านได้ ตัวรับจะอนุญาตให้รุ่นเดิมทำงานระหว่างรอสลับ แต่จะรับเฉพาะ artifact ที่ใช้ checksum รุ่นใหม่
