# WebB Demo Payment Controls

## Intent

ให้ผู้ทดสอบเดิน Payment Flow ได้ครบก่อนเชื่อม API จริง โดยแสดงชัดเจนว่าเป็นการจำลองและไม่ติดต่อธนาคารหรือ Payment Provider

## Scope

- ใช้หน้าต่าง QR เดิมเป็นจุดรวม Test Controls
- รองรับผลลัพธ์ `สำเร็จ`, `ไม่สำเร็จ`, `ยกเลิก`, และ `หมดเวลา`
- ทุกปุ่มเปลี่ยนสถานะผ่าน Domain Operation กลางของคำสั่งซื้อ และสร้าง Payment/Audit Projection ตามพฤติกรรมเดิม
- สถานะสำเร็จเปิดสิทธิ์สอบและไปหน้าสำเร็จเหมือน Flow เดิม
- สถานะอื่นปิดหน้าต่าง แสดงผลภาษาไทย และไม่สร้างสิทธิ์สอบ
- ปุ่มต้องระบุว่าเป็น Demo/Test และมี `type="button"`, `aria-label` ที่เหมาะสม

## Non-goals

- ไม่เชื่อม API, PostgreSQL, ธนาคาร หรือ Payment Provider
- ไม่เปิด Prototype Endpoint
- ไม่เพิ่ม Refund ในหน้าต่างชำระเงิน เพราะ Refund เป็นธุรกรรมหลังชำระสำเร็จและมี Flow ฝั่ง Admin อยู่แล้ว
- ไม่เปลี่ยนข้อมูล ราคา Login หรือ WebA

## Approaches

- เลือก: Test Controls ใน QR modal เดิม — ผู้ใช้เห็นบริบทคำสั่งซื้อและเวลาคงเหลือในจุดเดียว
- ไม่เลือก: แผงปุ่มแยกบน Checkout — มองเห็นง่ายกว่าแต่รบกวนหน้าลูกค้าและทำให้มี Payment UI ซ้ำ

## Verification

- Unit/domain tests ยืนยัน mapping ของแต่ละปุ่มกับสถานะคำสั่งซื้อ และยืนยันว่าเฉพาะ `สำเร็จ` เท่านั้นที่สร้าง Entitlement
- TypeScript และ WebB regression suite ต้องผ่าน
- Browser test ต่อเฉพาะช่วง Checkout → Payment modal โดยไม่เริ่ม Flow ทั้งระบบใหม่
