"use client";

import { resetAdminMockData } from "./mock-access";

import type { Dispatch, ReactNode, SetStateAction } from "react";
import { toast } from "react-toastify";
import { LuPlus, LuTrash2 } from "react-icons/lu";
import { safeWrite, writeSocialSettings, writeWebBHomeSettings, type SocialSettings, type WebBHomeSettings } from "../demo-store";
import { confirmWebBAction } from "../confirm";
import WebBAdminInput from "../WebBAdminInput";
import WebBAdminTextarea from "../WebBAdminTextarea";
import { WebBImage } from "../WebBImage";
import { adminMockKey } from "../webb-admin-mock-store";
import { Button, Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";
import { isLiveWebbAdmin } from "./webb-admin-api";
import AdminSettingsLiveScreen from "./AdminSettingsLiveScreen";

export default function AdminSettingsScreen({
  settingsTabs, openSales, setOpenSales, socialSettings, setSocialSettings,
  homePageSettings, setHomePageSettings, paymentProvider, simulateWebhook,
  checkPaymentProvider, handleHomeCoverUpload, logAction, showReset,
}: {
  settingsTabs: ReactNode;
  openSales: boolean;
  setOpenSales: (next: boolean) => void;
  socialSettings: SocialSettings;
  setSocialSettings: Dispatch<SetStateAction<SocialSettings>>;
  homePageSettings: WebBHomeSettings;
  setHomePageSettings: Dispatch<SetStateAction<WebBHomeSettings>>;
  paymentProvider: string;
  simulateWebhook: () => void;
  checkPaymentProvider: () => void;
  handleHomeCoverUpload: (file: File | undefined, onReady: (src: string) => void) => void;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
  showReset: boolean;
}) {
  if (isLiveWebbAdmin()) return <AdminSettingsLiveScreen settingsTabs={settingsTabs} showReset={showReset} />;
  return <>
        <Section
          id="settings"
          title="ตั้งค่าระบบ"
          detail="จัดการการขาย ผู้ให้บริการที่กำหนดไว้ และช่องทางช่วยเหลือ"
          actionEnabledWhenReadOnly
          action={settingsTabs}
        >
          <div className="grid gap-4 xl:grid-cols-[.7fr_1.3fr]">
            <Panel>
              <h3 className="font-bold">การขายและชำระเงิน</h3>
              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm">
                <span className="text-slate-500">ผู้ให้บริการชำระเงิน</span>
                <b>
                    Payso{" "}
                  <small className="font-normal text-slate-500">
                    · ล็อคไว้
                  </small>
                </b>
              </div>
              <label className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm">
                <span>
                  <b>เปิดขายชุดสอบ</b>
                  <small className="mt-1 block text-xs text-slate-500">
                    สถานะจำลองของหลังบ้าน · ไม่เปลี่ยนหน้าผู้เรียน
                  </small>
                </span>
                <WebBAdminInput
                  type="checkbox"
                  checked={openSales}
                  onChange={() => {
                    const next = !openSales;
                    setOpenSales(next);
                    logAction("เปลี่ยนการเปิดขาย", "Web-B");
                  }}
                />
              </label>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    logAction("บันทึกการตั้งค่าชำระเงิน", paymentProvider, "none");
                    toast.success("บันทึกการตั้งค่าชำระเงินสำเร็จ");
                  }}
                >
                  บันทึกการตั้งค่า
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    simulateWebhook();
                    toast.info("จำลองยิง Webhook เรียบร้อย");
                  }}
                >
                  ทดสอบ Webhook
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    checkPaymentProvider();
                    toast.info("ตรวจสอบสถานะ Payso เรียบร้อย");
                  }}
                >
                  ตรวจสถานะ Payso
                </Button>
              </div>
              
            </Panel>
            <Panel>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold">ช่องทางติดต่อและช่วยเหลือ</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    ตั้งค่าช่องทางที่แสดงบนหน้า Web B
                  </p>
                </div>
                <Button
                  onClick={() => {
                    safeWrite(adminMockKey("social-settings"), socialSettings);
                    writeSocialSettings(socialSettings);
                    logAction("บันทึกช่องทางติดต่อ", "WEB-B Admin", "none");
                    toast.success("บันทึกช่องทางติดต่อสำเร็จ");
                  }}
                >
                  บันทึกช่องทาง
                </Button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ["lineId", "LINE ID", "@บัญชี LINE"],
                    ["lineUrl", "ลิงก์ LINE", "https://line.me/..."],
                    ["facebookUrl", "Facebook", "https://facebook.com/..."],
                    ["instagramUrl", "Instagram", "https://instagram.com/..."],
                    ["tiktokUrl", "TikTok", "https://tiktok.com/@..."],
                    ["youtubeUrl", "YouTube", "https://youtube.com/@..."],
                    ["shopeeUrl", "ลิงก์ร้านค้า Shopee", "https://shopee.co.th/..."],
                    ["supportEmail", "อีเมลช่วยเหลือ", "support@example.com"],
                  ] as [keyof SocialSettings, string, string][]
                ).map(([key, label, placeholder]) => (
                  <label
                    className="grid gap-1 text-xs font-semibold text-slate-600"
                    key={key}
                  >
                    {label}
                    <WebBAdminInput
                      value={socialSettings[key]}
                      onChange={(event) =>
                        setSocialSettings((current) => ({
                          ...current,
                          [key]: event.target.value,
                        }))
                      }
                      placeholder={placeholder}
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-amber-400"
                    />
                  </label>
                ))}
              </div>
            </Panel>
          </div>
          <Panel>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold">ภาพหน้าปกและเนื้อหาหน้าแรก</h3>
                <p className="mt-1 text-xs text-slate-500">
                  อัปโหลดภาพหน้าปก และจัดการข้อมูลในหัวข้อ “ทำไมต้องสอบกับเรา?”
                </p>
              </div>
              <Button
                onClick={() => {
                  writeWebBHomeSettings(homePageSettings);
                  logAction("บันทึกภาพและเนื้อหาหน้าแรก", "หน้า Web B", "none");
                  toast.success("บันทึกภาพและเนื้อหาหน้าแรกสำเร็จ");
                }}
              >
                บันทึกหน้าแรก
              </Button>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {([
                ["studentCover", "หน้าปกเว็บบ์ / หน้านักเรียน"],
                ["confidenceCover", "เพิ่มความมั่นใจก่อนสอบจริง!"],
                ["freeTrialCover", "ทดลองระบบสอบฟรี"],
                ["tcasMockCover", "ภาพ เรียนต่อมหาลัย TCAS 70 MOCK Exam"],
              ] as const).map(([key, label]) => (
                <label className="grid content-start gap-2 text-xs font-semibold text-slate-700" key={key}>
                  {label}
                  <WebBImage
                    src={homePageSettings[key]}
                    alt={`ตัวอย่าง ${label}`}
                    className="h-32 w-full rounded-xl border border-slate-200 object-cover"
                  />
                  <small id={`wb-legacy-${key}-upload-hint`} className="wb-image-upload-hint">WebP · ไม่เกิน 8 MB</small>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label={`เลือกรูป ${label}`}
                    aria-describedby={`wb-legacy-${key}-upload-hint`}
                    className="block max-w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold file:text-slate-700"
                    onChange={(event) => handleHomeCoverUpload(event.target.files?.[0], (src) =>
                      setHomePageSettings((current) => ({ ...current, [key]: src })),
                    )}
                  />
                </label>
              ))}
            </div>
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold">ทำไมต้องสอบกับเรา?</h4>
                  <p className="mt-1 text-xs text-slate-500">เพิ่ม แก้ไข หรือลบหัวข้อและคำอธิบายได้</p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    setHomePageSettings((current) => ({
                      ...current,
                      benefits: [...current.benefits, {
                        id: `benefit-${Date.now()}`,
                        title: "หัวข้อใหม่",
                        detail: "รายละเอียด",
                        image: current.benefits[0]?.image || "/images/webb/students-demo.png",
                      }],
                    }));
                    toast.info("เพิ่มหัวข้อใหม่แล้ว อย่าลืมกดบันทึกหน้าแรก");
                  }}
                >
                  <LuPlus aria-hidden="true" className="mr-2 size-4" />
                  เพิ่มหัวข้อ
                </Button>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {homePageSettings.benefits.map((benefit, index) => (
                  <article className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[120px_1fr]" key={benefit.id}>
                    <div className="grid content-start gap-2">
                      <WebBImage src={benefit.image} alt={`ภาพ ${benefit.title}`} className="h-24 w-full rounded-lg object-cover" />
                      <small id={`wb-legacy-benefit-${index}-upload-hint`} className="wb-image-upload-hint">WebP · ไม่เกิน 8 MB</small>
                      <label className="text-[11px] font-semibold text-slate-600">
                        เปลี่ยนรูปหัวข้อ
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          aria-label={`เลือกรูป ${benefit.title}`}
                          aria-describedby={`wb-legacy-benefit-${index}-upload-hint`}
                          className="mt-1 block w-full text-[10px] text-slate-500"
                          onChange={(event) => handleHomeCoverUpload(event.target.files?.[0], (src) =>
                            setHomePageSettings((current) => ({
                              ...current,
                              benefits: current.benefits.map((item) => item.id === benefit.id ? { ...item, image: src } : item),
                            })),
                          )}
                        />
                      </label>
                    </div>
                    <div className="grid content-start gap-2">
                      <WebBAdminInput
                        value={benefit.title}
                        aria-label="ชื่อหัวข้อ"
                        onChange={(event) => setHomePageSettings((current) => ({
                          ...current,
                          benefits: current.benefits.map((item) => item.id === benefit.id ? { ...item, title: event.target.value } : item),
                        }))}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                      <WebBAdminTextarea
                        value={benefit.detail}
                        aria-label="รายละเอียดหัวข้อ"
                        onChange={(event) => setHomePageSettings((current) => ({
                          ...current,
                          benefits: current.benefits.map((item) => item.id === benefit.id ? { ...item, detail: event.target.value } : item),
                        }))}
                        className="min-h-20 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                      />
                      <Button
                        variant="outline"
                        onClick={() => {
                          setHomePageSettings((current) => ({
                            ...current,
                            benefits: current.benefits.filter((item) => item.id !== benefit.id),
                          }));
                          toast.info(`ลบหัวข้อ "${benefit.title}" แล้ว (กดบันทึกหน้าแรกเพื่อจัดเก็บ)`);
                        }}
                        aria-label={`ลบหัวข้อ ${benefit.title}`}
                        title={`ลบหัวข้อ ${benefit.title}`}
                      >
                        <LuTrash2 aria-hidden="true" className="mr-2 size-4" />
                        ลบหัวข้อนี้
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </Panel>
        </Section>

        {showReset && (
          <Panel className="flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div>
              <b>คืนค่าข้อมูลและการตั้งค่า</b>
              <p className="mt-1 text-xs text-slate-500">
                คืนข้อมูลตัวอย่างและการตั้งค่าของหลังบ้านเป็นค่าเริ่มต้น
              </p>
            </div>
            <Button
              variant="danger"
              onClick={async () => {
                const confirmed = await confirmWebBAction({
                  title: "คืนค่าข้อมูลเริ่มต้น",
                  text: "ข้อมูลตัวอย่างที่บันทึกในระบบหลังบ้าน WEBB นี้จะถูกลบและสร้างใหม่เมื่อเปิดหน้าอีกครั้ง",
                  confirmText: "คืนค่าเริ่มต้น",
                });
                if (!confirmed) return;
                resetAdminMockData();
                window.location.reload();
              }}
            >
              <LuTrash2 aria-hidden="true" className="mr-2 size-4" />
              คืนค่าเริ่มต้น
            </Button>
          </Panel>
        )}
  </>;
}
