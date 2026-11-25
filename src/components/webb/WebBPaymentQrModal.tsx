"use client";

import { QRCodeSVG } from "qrcode.react";
import { LuX } from "react-icons/lu";
import { formatWebbPaymentCountdown } from "./student/useWebbPaymentCountdown";

const qrCenterMark = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect width="32" height="32" rx="5" fill="#123e65"/><path d="M8 7h11a5 5 0 0 1 5 5v8h-5v-8H8v13h8v5H8a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5Z" fill="white"/><path d="M15 16h6v7l8 7H15V16Z" fill="#26b6ab"/></svg>',
)}`;

type WebBPaymentQrModalProps = {
  checkoutRef: string;
  totalPrice: number;
  remainingSeconds: number;
  busy?: boolean;
  error?: string;
  onClose: () => void;
  onDownload: () => void;
  onTestOutcome: (outcome: "สำเร็จ" | "ไม่สำเร็จ" | "ยกเลิก" | "หมดอายุ") => void;
};

export default function WebBPaymentQrModal({
  checkoutRef,
  totalPrice,
  remainingSeconds,
  busy = false,
  error,
  onClose,
  onDownload,
  onTestOutcome,
}: WebBPaymentQrModalProps) {
  const isExpired = remainingSeconds <= 0;
  const remainingTime = formatWebbPaymentCountdown(Math.max(0, remainingSeconds));

  return (
    <div className="wb-subject-payment-overlay">
      <button
        type="button"
        className="wb-subject-payment-backdrop"
        aria-label="ปิดหน้าชำระเงิน"
        onClick={onClose}
      />
      <section
        className="wb-subject-payment-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wb-subject-payment-title"
      >
        <button
          type="button"
          className="wb-subject-payment-close"
          aria-label="ปิด"
          onClick={onClose}
        >
          <LuX aria-hidden="true" className="size-5" />
        </button>

        <h2 id="wb-subject-payment-title">ทดสอบการชำระเงิน</h2>
        <p className="wb-subject-payment-intro">
          ตรวจสอบยอดและเลือกผลการชำระเงินจำลอง
        </p>

        <div className="wb-subject-qr-card">
          <div className="wb-subject-qr-brand" aria-label="QR สำหรับทดสอบ">
            <strong>QR สำหรับทดสอบ</strong>
          </div>

          <div className="wb-subject-qr-content">
            <span
              className={`wb-subject-qr-expiry${isExpired ? " is-expired" : ""}`}
              role="timer"
              aria-live="off"
            >
              {isExpired ? "หมดเวลาชำระเงิน" : `เหลือเวลา ${remainingTime}`}
            </span>
            <QRCodeSVG
              id="webb-demo-order-qr"
              className="wb-subject-qr-code"
              value={`STUDYUNITH-DEMO|${checkoutRef}|${totalPrice}`}
              size={128}
              level="H"
              imageSettings={{ src: qrCenterMark, width: 26, height: 26, excavate: true }}
              title={`QR ข้อมูลคำสั่งซื้อทดลอง ${checkoutRef} ยอด ${totalPrice} บาท ไม่ใช่ QR ชำระเงินจริง`}
            />
            <strong className="wb-subject-qr-payee">บริษัทเรียนต่อมหาลัย จำกัด</strong>
            <p className="wb-subject-qr-note">
              QR สำหรับทดสอบเท่านั้น ไม่สามารถชำระเงินจริงได้
            </p>
            <p className="wb-subject-qr-amount">
              ยอดที่ต้องชำระ <b>{totalPrice} บาท</b>
            </p>
            <button type="button" className="wb-subject-qr-download" onClick={onDownload} disabled={isExpired}>
              ดาวน์โหลด QR Code
            </button>
          </div>
        </div>

        <div className="wb-subject-payment-instructions">
          <strong>วิธีทดสอบการชำระเงิน</strong>
          <ol>
            <li>ตรวจสอบรายการและยอดเงินจำลอง</li>
            <li>เลือกผลการทดสอบด้านล่าง</li>
            <li>ตรวจสอบสถานะคำสั่งซื้อ</li>
          </ol>
        </div>
        {error && <p className="wb-pick-notice" role="alert">{error}</p>}
        <div className="space-y-2" aria-label="ทดสอบผลการชำระเงิน">
          <strong className="block text-sm text-slate-600">โหมดทดสอบการชำระเงิน (Demo)</strong>
          <button type="button" className="wb-subject-payment-simulate" onClick={() => onTestOutcome("สำเร็จ")} disabled={busy || isExpired} aria-label="ทดสอบชำระเงินสำเร็จ">
            ทดสอบ: ชำระเงินสำเร็จ
          </button>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button type="button" className="wb-subject-qr-download" onClick={() => onTestOutcome("ไม่สำเร็จ")} disabled={busy || isExpired}>ทดสอบ: ไม่สำเร็จ</button>
            <button type="button" className="wb-subject-qr-download" onClick={() => onTestOutcome("ยกเลิก")} disabled={busy || isExpired}>ทดสอบ: ยกเลิก</button>
            <button type="button" className="wb-subject-qr-download" onClick={() => onTestOutcome("หมดอายุ")} disabled={busy}>{isExpired ? "บันทึกสถานะหมดเวลา" : "ทดสอบ: หมดเวลา"}</button>
          </div>
        </div>
      </section>
    </div>
  );
}
