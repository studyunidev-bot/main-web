"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "react-toastify";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { fetchAdminSettingsApi, saveAdminSettingsApi, type AdminWebbSettings, type WebbSalesRuntime } from "./webb-admin-api";
import { Button, Panel } from "../WebBAdminPrimitives";
import WebBAdminInput from "../WebBAdminInput";
import WebBAdminTextarea from "../WebBAdminTextarea";
import { WebBImage } from "../WebBImage";
import { compressHomeCover } from "./admin-mutations";
import { defaultWebBHomeSettings } from "../demo-store";
import { parseWebBHomeSettings, type WebBHomeSettings } from "../webb-home-settings-contract";
import { emptyWebBBrandingSettings, emptyWebBSocialSettings, webbBrandingSettingsSchema } from "../webb-social-settings-contract";
import { LuPlus, LuTrash2 } from "react-icons/lu";
import { Section } from "./AdminSection";

const fields: [keyof typeof emptyWebBSocialSettings, string, string][] = [
  ["lineId", "LINE ID", "@account"], ["lineUrl", "ลิงก์ LINE", "https://line.me/..."],
  ["facebookUrl", "Facebook", "https://facebook.com/..."], ["instagramUrl", "Instagram", "https://instagram.com/..."],
  ["facebookName", "ชื่อ Facebook ที่แสดงใน Footer", "ชื่อเพจ Facebook"],
  ["tiktokUrl", "TikTok", "https://tiktok.com/@..."], ["youtubeUrl", "YouTube", "https://youtube.com/@..."],
  ["supportEmail", "อีเมลช่วยเหลือ", "support@example.com"],
  ["shopeeUrl", "ลิงก์ร้านค้า Shopee", "https://shopee.co.th/..."],
];

const homePageSlots: { key: keyof Omit<WebBHomeSettings, "benefits">; label: string; dimensions: string; imageLimit?: readonly [number, number] }[] = [
  { key: "studentCover", label: "หน้าปกเว็บบ์ / หน้านักเรียน", dimensions: "แนะนำ 1654 × 423 px · แบนเนอร์กว้าง" },
  { key: "confidenceCover", label: "เพิ่มความมั่นใจก่อนสอบจริง!", dimensions: "แนะนำ 1200 × 900 px · สัดส่วน 4:3" },
  { key: "freeTrialCover", label: "ทดลองระบบสอบฟรี", dimensions: "แนะนำ 1600 × 1000 px · สัดส่วน 16:10", imageLimit: [1600, 1000] },
  { key: "tcasMockCover", label: "ภาพ เรียนต่อมหาลัย TCAS 70 MOCK Exam", dimensions: "แบนเนอร์ 2560 × 800 px · โปสเตอร์สูงสุด 2560 × 3200 px", imageLimit: [2560, 3200] },
];

export default function AdminSettingsLiveScreen({ settingsTabs, showReset }: { settingsTabs: ReactNode; showReset: boolean }) {
  const [sales, setSales] = useState({ openSales: false });
  const [salesRuntime, setSalesRuntime] = useState<WebbSalesRuntime>();
  const [social, setSocial] = useState(emptyWebBSocialSettings);
  const [branding, setBranding] = useState(emptyWebBBrandingSettings);
  const [homePage, setHomePage] = useState<WebBHomeSettings>(defaultWebBHomeSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const paymentDemoEnabled = salesRuntime?.paymentDemoEnabled === true;

  function applySettings({ data, salesRuntime }: Awaited<ReturnType<typeof fetchAdminSettingsApi>>) {
    const values = data as AdminWebbSettings;
      setSales(values.sales ?? { openSales: salesRuntime?.open ?? false });
      setSalesRuntime(salesRuntime);
      setSocial({ ...emptyWebBSocialSettings, ...values.social });
      setBranding(webbBrandingSettingsSchema.safeParse(values.branding).data ?? emptyWebBBrandingSettings);
      setHomePage(parseWebBHomeSettings(values.homePage) ?? defaultWebBHomeSettings);
  }
  function loadError(cause: unknown) {
    setError(cause instanceof Error ? cause.message : "อ่านการตั้งค่าจากระบบไม่สำเร็จ");
  }
  async function reload() {
    setLoading(true); setError("");
    try { applySettings(await fetchAdminSettingsApi()); }
    catch (cause) { loadError(cause); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    void fetchAdminSettingsApi().then((data) => { if (active) applySettings(data); })
      .catch((cause) => { if (active) loadError(cause); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(key: keyof AdminWebbSettings) {
    setSaving(true); setError(""); setNotice("");
    const labelMap = { sales: "การขายและชำระเงิน", social: "ช่องทางติดต่อและช่วยเหลือ", homePage: "ภาพหน้าปกและเนื้อหาหน้าแรก", branding: "ข้อมูลบริษัทและโลโก้" };
    try {
      await saveAdminSettingsApi(key, { sales, social, homePage, branding }[key]);
      await reload();
      const successMsg = `บันทึก${labelMap[key]}สำเร็จ`;
      setNotice(successMsg);
      toast.success(successMsg);
    } catch (cause) {
      const errorMsg = cause instanceof Error ? cause.message : "บันทึกการตั้งค่าไม่สำเร็จ";
      setError(errorMsg);
      toast.error(errorMsg);
    }
    finally { setSaving(false); }
  }

  async function uploadCover(file: File | undefined, onReady: (src: string) => void, isLogo = false, imageLimit?: readonly [number, number]) {
    if (!file) return;
    if (isLogo) setUploadingLogo(true);
    setError(""); setNotice("");
    try {
      const src = await (isLogo ? compressHomeCover(file, 440, 128)
        : imageLimit ? compressHomeCover(file, ...imageLimit, true) : compressHomeCover(file));
      onReady(src);
      toast.success(isLogo ? "เตรียมโลโก้แล้ว กรุณากดบันทึกข้อมูลบริษัทและโลโก้" : "อัปโหลดและประมวลผลรูปภาพสำเร็จ (กดบันทึกหน้าแรกเพื่อจัดเก็บ)");
    } catch (cause) {
      const errorMsg = cause instanceof Error ? cause.message : "เตรียมรูปภาพไม่สำเร็จ";
      setError(errorMsg);
      toast.error(errorMsg);
    }
    finally { if (isLogo) setUploadingLogo(false); }
  }

  return <Section id="settings" title="ตั้งค่าระบบ" detail="จัดการการขาย ผู้ให้บริการที่กำหนดไว้ และช่องทางช่วยเหลือ" actionEnabledWhenReadOnly action={settingsTabs}>
    <div className="grid gap-4 xl:grid-cols-[.7fr_1.3fr]">
      <Panel>
        <h3 className="font-bold">การขายและชำระเงิน</h3>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
          <span className="text-slate-500">ผู้ให้บริการชำระเงิน</span>
          {paymentDemoEnabled ? <b>ชำระเงินจำลอง (Demo)</b> : <b>Payso <small className="font-normal text-slate-500">· ล็อคไว้</small></b>}
        </div>
        {paymentDemoEnabled ? (
          <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">เปิดหรือพักการขายแต่ละชุดได้ที่คลังข้อสอบ ระบบจะจำลองผลชำระเงินโดยไม่มีการตัดเงินจริง</p>
        ) : (
          <>
            <label className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm">
              <span><b>เปิดขายชุดสอบ</b><small className="mt-1 block text-xs text-slate-500">{salesRuntime?.serverEnabled === false
                ? "เซิร์ฟเวอร์ยังปิดรับคำสั่งซื้อ"
                : salesRuntime?.open ? "ระบบอนุญาตให้ซื้อชุดสอบที่พร้อมขาย" : "ระบบยังปิดการขายชุดสอบ"}</small></span>
              <WebBAdminInput type="checkbox" aria-label="เปิดขายชุดสอบ" checked={sales.openSales} disabled={loading || saving} onChange={(e) => setSales({ openSales: e.target.checked })} />
            </label>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button disabled={loading || saving} onClick={() => void save("sales")}>{saving ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}</Button>
              <Button variant="outline" disabled title="ยังไม่มี Live API สำหรับทดสอบ Webhook">ทดสอบ Webhook</Button>
              <Button variant="outline" disabled title="สถานะผู้ให้บริการกำหนดโดย Environment">ตรวจสถานะ Payso</Button>
            </div>
          </>
        )}
      </Panel>
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-bold">ช่องทางติดต่อและช่วยเหลือ</h3>
            <p className="mt-1 text-xs text-slate-500">ตั้งค่าช่องทางที่แสดงบนหน้า Web B</p>
          </div>
          <Button disabled={loading || saving} onClick={() => void save("social")}>{saving ? "กำลังบันทึก…" : "บันทึกช่องทาง"}</Button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(([key, label, placeholder]) => <label className="grid gap-1 text-xs font-semibold text-slate-600" key={key}>
            {label}<WebBAdminInput value={social[key]} placeholder={placeholder} disabled={loading || saving} onChange={(e) => setSocial((current) => ({ ...current, [key]: e.target.value }))} />
          </label>)}
        </div>
      </Panel>
    </div>
    <Panel className="mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="font-bold">ข้อมูลบริษัทและโลโก้</h3>
        <Button disabled={loading || saving || uploadingLogo} onClick={() => void save("branding")}>บันทึกข้อมูลบริษัทและโลโก้</Button>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="grid gap-3">
          <label className="grid gap-1 text-xs font-semibold text-slate-600">
            ชื่อบริษัทใน Footer
            <WebBAdminInput value={branding.companyName} maxLength={160} disabled={loading || saving} onChange={(e) => setBranding((current) => ({ ...current, companyName: e.target.value }))} />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-slate-600">
            ข้อความแนะนำบริษัทใน Footer
            <WebBAdminTextarea value={branding.companyDescription} maxLength={1000} disabled={loading || saving} onChange={(e) => setBranding((current) => ({ ...current, companyDescription: e.target.value }))} />
          </label>
        </div>
        <div className="grid content-start gap-2">
          <label className="grid gap-2 text-xs font-semibold text-slate-600">
            โลโก้ Navbar และ Footer
            <WebBAdminInput type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="wb-brand-logo-upload-hint" value="" disabled={loading || saving || uploadingLogo} onChange={(event) => void uploadCover(event.target.files?.[0], (logo) => setBranding((current) => ({ ...current, logo })), true)} />
          </label>
          {branding.logo && <div className="flex flex-wrap items-center gap-3">
            <WebBImage src={branding.logo} alt="โลโก้ Navbar และ Footer" className="h-12 w-40 object-contain object-left" />
            <Button variant="outline" disabled={loading || saving || uploadingLogo} onClick={() => setBranding((current) => ({ ...current, logo: "" }))}>
              <LuTrash2 aria-hidden="true" className="mr-2 size-4" />ใช้โลโก้เดิม
            </Button>
          </div>}
          <small id="wb-brand-logo-upload-hint" className="wb-image-upload-hint">แนะนำ 440 × 128 px · WebP · ไม่เกิน 8 MB</small>
        </div>
      </div>
    </Panel>
    <Panel className="mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold">ภาพหน้าปกและเนื้อหาหน้าแรก</h3>
          <p className="mt-1 text-xs text-slate-500">อัปโหลดภาพหน้าปก และจัดการข้อมูลในหัวข้อ “ทำไมต้องสอบกับเรา?”</p>
        </div>
        <Button disabled={loading || saving} onClick={() => void save("homePage")}>{saving ? "กำลังบันทึก…" : "บันทึกหน้าแรก"}</Button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {homePageSlots.map(({ key, label, dimensions, imageLimit }) => <label className="grid content-start gap-2 text-xs font-semibold text-slate-600" key={key}>
          <span>{label}</span>
          <WebBImage src={homePage[key]} alt={`ตัวอย่าง ${label}`} className="h-32 w-full rounded-xl border border-slate-200 object-cover" />
          <small id={`wb-${key}-upload-hint`} className="wb-image-upload-hint">{dimensions} · WebP · ไม่เกิน 8 MB</small>
          <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={`เลือกรูป ${label}`} aria-describedby={`wb-${key}-upload-hint`} disabled={loading || saving} className="block max-w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold file:text-slate-700" onChange={(event) => void uploadCover(event.target.files?.[0], (src) => setHomePage((current) => ({ ...current, [key]: src })), false, imageLimit)} />
        </label>)}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div>
          <h4 className="font-semibold">ทำไมต้องสอบกับเรา?</h4>
          <p className="mt-1 text-xs text-slate-500">เพิ่ม แก้ไข หรือลบหัวข้อและคำอธิบายได้</p>
        </div>
        <Button variant="outline" disabled={loading || saving || homePage.benefits.length >= 12} onClick={() => {
          setHomePage((current) => ({
            ...current,
            benefits: [
              ...current.benefits,
              {
                id: `benefit-${safeRandomUUID()}`,
                title: "หัวข้อใหม่",
                detail: "รายละเอียด",
                image: current.benefits[0]?.image || "/images/webb/students-demo.png",
              },
            ],
          }));
          toast.info("เพิ่มหัวข้อใหม่แล้ว อย่าลืมกดบันทึกหน้าแรก");
        }}>
          <LuPlus aria-hidden="true" className="mr-2 size-4" />เพิ่มหัวข้อ
        </Button>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {homePage.benefits.map((benefit, index) => <article className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[120px_1fr]" key={benefit.id}>
          <div className="grid content-start gap-2">
            <WebBImage src={benefit.image} alt={`ภาพ ${benefit.title}`} className="h-24 w-full rounded-lg object-cover" />
            <small id={`wb-benefit-${index}-upload-hint`} className="wb-image-upload-hint">แนะนำ 1200 × 900 px (4:3) · WebP · ไม่เกิน 8 MB</small>
            <label className="text-[11px] font-semibold text-slate-600">เปลี่ยนรูปหัวข้อ
              <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={`เลือกรูป ${benefit.title}`} aria-describedby={`wb-benefit-${index}-upload-hint`} disabled={loading || saving} className="mt-1 block w-full text-[10px] text-slate-500" onChange={(event) => void uploadCover(event.target.files?.[0], (src) => setHomePage((current) => ({ ...current, benefits: current.benefits.map((item) => item.id === benefit.id ? { ...item, image: src } : item) })))} />
            </label>
          </div>
          <div className="grid content-start gap-2">
            <WebBAdminInput value={benefit.title} aria-label="ชื่อหัวข้อ" disabled={loading || saving} onChange={(event) => setHomePage((current) => ({ ...current, benefits: current.benefits.map((item) => item.id === benefit.id ? { ...item, title: event.target.value } : item) }))} />
            <WebBAdminTextarea value={benefit.detail} aria-label="รายละเอียดหัวข้อ" disabled={loading || saving} onChange={(event) => setHomePage((current) => ({ ...current, benefits: current.benefits.map((item) => item.id === benefit.id ? { ...item, detail: event.target.value } : item) }))} className="min-h-20 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <Button variant="outline" disabled={loading || saving} onClick={() => {
              setHomePage((current) => ({ ...current, benefits: current.benefits.filter((item) => item.id !== benefit.id) }));
              toast.info(`ลบหัวข้อ "${benefit.title}" แล้ว (กดบันทึกหน้าแรกเพื่อจัดเก็บ)`);
            }} aria-label={`ลบหัวข้อ ${benefit.title}`} title={`ลบหัวข้อ ${benefit.title}`}><LuTrash2 aria-hidden="true" className="mr-2 size-4" />ลบหัวข้อนี้</Button>
          </div>
        </article>)}
      </div>
    </Panel>
    {showReset && <Panel className="mt-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
      <div><b>คืนค่าข้อมูลและการตั้งค่า</b><p className="mt-1 text-xs text-slate-500">การคืนค่าเริ่มต้นไม่พร้อมใช้งานใน Live mode</p></div>
      <Button variant="danger" disabled title="ปิดไว้เพื่อป้องกันการเปลี่ยนข้อมูล Live">คืนค่าเริ่มต้น</Button>
    </Panel>}
    {loading && <p role="status" className="mt-3 text-sm">กำลังอ่านข้อมูล Live…</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-3 text-sm text-green-700">{notice}</p>}
  </Section>;
}
