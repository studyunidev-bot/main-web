"use client";

import WebBExamApprovals from "../WebBExamApprovals";
import { Panel } from "../WebBAdminPrimitives";
import { Section } from "./AdminSection";

export default function AdminApprovalsScreen({ isExamManagement, isDetail, selectedExamProduct, canManage }: {
  isExamManagement: boolean;
  isDetail: boolean;
  selectedExamProduct?: { id: string; name: string };
  canManage: boolean;
}) {
  return (
        <Section
          id="approvals"
          title={
            isExamManagement
              ? "2 · คำร้องขอสอบใหม่"
              : "คำร้องสอบใหม่"
          }
          detail={
            isExamManagement
              ? "อ่านเหตุผลและตรวจรายการซื้อที่ผูกกับคำร้อง แล้วเลือกอนุมัติเปิดสอบใหม่หรือปฏิเสธ"
              : "ตรวจคำร้องที่ผู้เรียนส่งจากรายการซื้อและบันทึกผลการพิจารณา"
          }
        >
          <Panel>
            <WebBExamApprovals
              compact
              productId={
                isDetail ? selectedExamProduct?.id : undefined
              }
              productName={
                isDetail ? selectedExamProduct?.name : undefined
              }
              canManage={
                canManage
              }
            />
          </Panel>
        </Section>

  );
}
