const card = "rounded-xl border border-stroke bg-white shadow-1 dark:border-stroke-dark dark:bg-gray-dark";

const guides = [
  {
    id: "dashboard",
    title: "ภาพรวม",
    summary: "ติดตามใบสมัคร ผลสอบ และการเช็กอิน",
    steps: [
      "เลือกวันที่เริ่มต้นและวันที่สิ้นสุดจากปฏิทินภาษาไทย แล้วกดค้นหาข้อมูลเพื่อกรองสถิติการเช็กอิน",
      "ดูกราฟเช็กอินรายชั่วโมง สัดส่วนผู้เช็กอินเทียบกับใบสมัครทั้งปี และอันดับสนามสอบตามจำนวนเช็กอิน",
      "ตรวจค่าเฉลี่ย TGAT คำขอสละสิทธิ์ที่รอพิจารณา และรอบเช็กอินที่เปิดอยู่",
    ],
    note: "หน้าภาพรวมอัปเดตอัตโนมัติทุก 30 วินาทีขณะเปิดหน้า",
  },
  {
    id: "students",
    title: "นักเรียน",
    summary: "ค้นผู้สมัครและตรวจความเชื่อมโยงของใบสมัครกับสนามสอบ",
    steps: [
      "ค้นด้วยเลขประจำตัว ชื่อ โรงเรียน อีเมล หรือโทรศัพท์",
      "กรองด้วยแหล่งข้อมูล ปีการศึกษา และรายการที่รอจับคู่สนาม",
      "เปิดรายละเอียดของนักเรียนเพื่อดูข้อมูลติดต่อและใบสมัครทั้งหมด",
    ],
    note: "Admin และ Super Admin สามารถซ่อนข้อมูลได้ โดยระบบเก็บประวัติเดิมไว้",
  },
  {
    id: "enrollments",
    title: "ใบสมัครและสถานะ",
    summary: "ติดตามและแก้ไขสถานะแยกตามใบสมัคร",
    steps: [
      "ค้นด้วยชื่อ เลขประจำตัว หรือบาร์โค้ด และกรองด้วยปีการศึกษาหรือสถานะ",
      "อ่านสถานะภาษาไทยในตาราง ฉบับร่าง ยืนยันสิทธิ์สำเร็จ ชำระเงินแล้ว หรือยกเลิกแล้ว",
      "เลือกสถานะในแถวของใบสมัคร และตรวจรายละเอียดก่อนยืนยันการยกเลิก",
    ],
    note: "ใบสมัครที่สละสิทธิ์เสร็จแล้วจะเปิดสิทธิ์กลับจากหน้านี้ไม่ได้",
  },
  {
    id: "imports",
    title: "นำเข้าข้อมูล Excel",
    summary: "นำเข้าข้อมูลสนามสอบ ผู้สมัคร Onsite และผู้สมัครสอบจำลอง",
    steps: [
      "กำหนดปีการศึกษา พ.ศ. รอบสอบ และเลือกวันที่จากปฏิทินภาษาไทยเมื่อมีวันที่สอบ",
      "เลือกไฟล์ Excel หรือ CSV แล้วกดตรวจสอบ Preview เพื่ออ่านจำนวนแถวและรายการที่จะเปลี่ยน",
      "ตรวจข้อผิดพลาดก่อนกดยืนยันนำเข้า แล้วดูผลและชื่อไฟล์ในประวัติการนำเข้า",
      "หากนำเข้าผิด ให้ผู้มีสิทธิ์ตรวจประวัติและเลือกย้อนกลับรายการ",
    ],
    note: "Preview มีวันหมดอายุ ระบบจะปฏิเสธการย้อนกลับเมื่อข้อมูลที่เกี่ยวข้องถูกแก้ไขภายหลัง",
  },
  {
    id: "forfeits",
    title: "คำขอสละสิทธิ์",
    summary: "ติดตามคำขอและบันทึกผลแยกตามใบสมัคร",
    steps: [
      "ค้นด้วยชื่อ เลขประจำตัว บาร์โค้ด เหตุผล หรือสนามสอบ และเลือกตัวกรอง",
      "กดไอคอนดูรายละเอียดในแถว เพื่ออ่านข้อมูลผู้ติดต่อ เหตุผล และใบสมัครที่เกี่ยวข้อง",
      "เปลี่ยนสถานะคำขอและตรวจใบสมัครที่เชื่อมอยู่ก่อนยืนยันสถานะสำเร็จ",
      "ใช้ปุ่มส่งออก Excel เพื่อส่งออกรายการตามตัวกรองที่เลือก",
    ],
    note: "สถานะสำเร็จจะยกเลิกใบสมัครที่เชื่อมอยู่และปิดการแก้ไขสถานะคำขอ",
  },
  {
    id: "checkin",
    title: "Check-in หน้างาน",
    summary: "เปิดรอบประจำจุดสอบและยืนยันการเข้าสอบด้วยบาร์โค้ด",
    steps: [
      "เลือกรอบสอบและสนาม แล้วเปิดรอบเช็กอินของจุดปฏิบัติงาน",
      "สแกนหรือกรอกบาร์โค้ด 8 หลักแล้วกด Enter หรือกด ยืนยัน Check-in",
      "เปิดตัวเลือกส่งเมื่อเครื่องสแกนกด Tab เฉพาะจุดที่ใช้เครื่องสแกนแบบส่ง Tab",
      "ตรวจชื่อ สนาม เวลา และข้อความผลการเช็กอิน แล้วทวนยอดจากรายการล่าสุด",
    ],
    note: "การเปิดรอบใหม่ปิดรอบเดิมของบัญชีนี้ โดยระบบยังเก็บประวัติและกันการเช็กอินซ้ำ",
  },
  {
    id: "settings",
    title: "ตั้งค่าระบบ",
    summary: "จัดการหน้าผู้สมัคร รอบเปิดระบบ และแบนเนอร์",
    steps: [
      "เปิดหรือปิดหน้าผู้สมัครและระบบเช็กอินตามสิทธิ์ของบัญชี",
      "เลือกวันเริ่มและวันสิ้นสุดจากปฏิทินภาษาไทย แล้วกำหนดเวลาไทยสำหรับแต่ละวัน",
      "แก้ประกาศ ลิงก์เอกสาร Facebook และ LINE OA หรืออัปโหลดแบนเนอร์หน้าค้นหากับหน้ารายละเอียด",
      "กดบันทึก แล้วเปิดหน้าผู้สมัครเพื่อตรวจผล",
    ],
    note: "กำหนดเวลาเปิดและปิดได้เฉพาะ Super Admin รูปภาพรองรับ JPEG, PNG และ WebP ขนาดไม่เกิน 5 MB",
  },
  {
    id: "users",
    title: "ผู้ใช้งาน Web A",
    summary: "สร้างบัญชีเจ้าหน้าที่และกำหนดสิทธิ์ตามหน้าที่",
    steps: [
      "ในส่วนสร้างบัญชีเจ้าหน้าที่ กรอกอีเมล ชื่อ-นามสกุล และรหัสผ่านอย่างน้อย 8 ตัว",
      "เลือกบทบาท แล้วกดสร้างผู้ใช้เพื่อเพิ่มบัญชีเข้า Web A",
      "ตรวจรายการบัญชี และเปิดหรือปิดการใช้งานเมื่อมีการเปลี่ยนหน้าที่",
    ],
    note: "สิทธิ์ของบัญชี Web A ใช้กับระบบนี้ตามบทบาทที่ได้รับ",
  },
];

export default function GatpatAdminManualPage() {
  return (
    <div className="space-y-6">
      <header className={`${card} p-5 sm:p-6`}>
        <h1 className="text-2xl font-bold text-dark dark:text-white">คู่มือการใช้งานหลังบ้าน Web A</h1>
        <nav aria-label="หัวข้อคู่มือ" className="mt-4 flex flex-wrap gap-2">
          {guides.map((guide) => (
            <a key={guide.id} href={`#${guide.id}`} className="rounded-lg bg-primary/5 px-3 py-2 text-sm font-medium text-primary transition hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              {guide.title}
            </a>
          ))}
        </nav>
        <p className="mt-4 text-sm text-dark-6">ตารางเริ่มที่ 10 รายการต่อหน้า ใช้ปุ่มก่อนหน้าและถัดไป หรือเปลี่ยนจำนวนรายการที่ด้านล่างตาราง</p>
      </header>

      <section className="rounded-xl border border-primary/15 bg-primary/5 p-5">
        <h2 className="font-semibold text-dark dark:text-white">ลำดับงานก่อนวันสอบ</h2>
        <ol className="mt-3 grid list-inside list-decimal gap-2 text-sm leading-6 text-dark-6 sm:grid-cols-2 xl:grid-cols-4">
          <li>นำเข้าข้อมูลและตรวจ Preview</li>
          <li>ตรวจนักเรียน ใบสมัคร และสนามสอบ</li>
          <li>ตั้งเวลาเปิดระบบ ประกาศ และแบนเนอร์</li>
          <li>เปิดรอบเช็กอินเมื่อพร้อมปฏิบัติงาน</li>
        </ol>
      </section>

      <section aria-label="ขั้นตอนการใช้งาน" className="grid gap-4 xl:grid-cols-2">
        {guides.map((guide) => (
          <article key={guide.id} id={guide.id} className={`${card} scroll-mt-4 overflow-hidden`}>
            <header className="border-b border-stroke bg-gray-2/60 px-5 py-4 dark:border-stroke-dark dark:bg-dark-2">
              <h2 className="text-lg font-semibold text-dark dark:text-white">{guide.title}</h2>
              <p className="mt-1 text-sm text-dark-6">{guide.summary}</p>
            </header>
            <div className="p-5">
              <ol className="list-outside list-decimal space-y-2 pl-5 text-sm leading-6 text-dark-6">
                {guide.steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
              <p className="mt-4 rounded-lg border border-amber/20 bg-amber/5 p-3 text-xs leading-5 text-dark-6">{guide.note}</p>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
