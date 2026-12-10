import { anonymizeAdminFixtureHistory } from "../demo-store";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { toast } from "react-toastify";
import { confirmWebBAction, inputWebBValue } from "../confirm";
import { formatThaiDateTimeValue } from "../data";
import type { DemoPurchase, DemoRankingResult } from "../demo-store";
import {
  storeExamArtifactForValidatedPart,
  type ExamDocumentVersionSelection,
  type ExamPlan,
} from "../exam-documents";
import {
  readAdminMockPurchases,
  readAdminMockRankings,
  writeAdminMockPurchases,
  writeAdminMockRankings,
} from "../webb-admin-mock-store";
import type {
  DemoAttempt,
  DemoExamDocument,
  DemoExamSet,
  DemoProduct,
  DemoSolution,
  DemoTicket,
  DemoWebhookEvent,
} from "./admin-domain-types";
import type { SolutionDraftState } from "./AdminModals";
import type { DemoOrder, DemoStudent } from "./admin-types";
import { IndexedDbExamArtifactStorage } from "../exam-artifact-storage";
import { isLiveWebbAdmin, uploadAdminExamArtifactApi } from "./webb-admin-api";
import { WEBB_HOME_IMAGE_MAX_LENGTH } from "../webb-home-settings-contract";

export function downloadCsv(
  filename: string,
  headings: string[],
  rows: (string | number)[][],
) {
  const csv = [headings, ...rows]
    .map((row) =>
      row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function compressHomeCover(file: File, maxWidth = 1400, maxHeight = 900, preserveDetail = false) {
  return new Promise<string>((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("เลือกไฟล์รูปภาพก่อน"));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error("รูปภาพต้องมีขนาดไม่เกิน 8 MB"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์รูปภาพไม่สำเร็จ"));
    reader.onload = () => {
      const source = String(reader.result);
      const image = new window.Image();
      image.onerror = () => reject(new Error("เปิดไฟล์รูปภาพไม่สำเร็จ"));
      image.onload = () => {
        const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
        if (preserveDetail && scale === 1 && source.startsWith("data:image/webp;base64,") && source.length <= WEBB_HOME_IMAGE_MAX_LENGTH) {
          resolve(source);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("เตรียมรูปภาพไม่สำเร็จ"));
          return;
        }
        if (preserveDetail) context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let encoded = canvas.toDataURL("image/webp", preserveDetail ? 0.9 : 0.78);
        if (preserveDetail && encoded.length > WEBB_HOME_IMAGE_MAX_LENGTH) {
          encoded = canvas.toDataURL("image/webp", 0.78);
          if (encoded.length > WEBB_HOME_IMAGE_MAX_LENGTH) {
            reject(new Error("รูปภาพยังมีขนาดใหญ่หลังบีบอัด กรุณาเลือกไฟล์ WebP ที่เล็กลง"));
            return;
          }
        }
        resolve(encoded);
      };
      image.src = source;
    };
    reader.readAsDataURL(file);
  });
}

export async function deleteAdminStudent({
  student,
  setStudents,
  setOrders,
  attempts,
  tickets,
  setDemoPurchases,
  setDemoRankings,
  logAction,
  hasTransactions = false,
}: {
  student: DemoStudent;
  setStudents: (next: DemoStudent[] | ((current: DemoStudent[]) => DemoStudent[])) => void;
  setOrders: (next: DemoOrder[] | ((current: DemoOrder[]) => DemoOrder[])) => void;
  attempts: DemoAttempt[];
  tickets: DemoTicket[];
  setDemoPurchases: Dispatch<SetStateAction<DemoPurchase[]>>;
  setDemoRankings: Dispatch<SetStateAction<DemoRankingResult[]>>;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
  hasTransactions?: boolean;
}) {
  if (student.status === "ลบข้อมูลแล้ว") return;
  if (hasTransactions) {
    toast.error("ไม่สามารถลบผู้เรียนที่มีประวัติการทำรายการได้ กรุณาใช้การระงับบัญชีแทน");
    return;
  }
  const confirmed = await confirmWebBAction({
    title: "ลบข้อมูลผู้เรียน",
    text: `ต้องการลบข้อมูลของ ${student.name} หรือไม่? บัญชีจะถูกลบออกจากระบบอย่างถาวร`,
    confirmText: "ลบข้อมูล",
  });
  if (!confirmed) return;
  setStudents((current) => current.filter((row) => row.id !== student.id));
  logAction(
    "ลบข้อมูลผู้เรียนออกจากระบบ",
    student.id,
  );
}

export function grantAdminManualEntitlement({
  student,
  productId,
  examSet,
  examStatus,
  selectedExamProduct,
  setDemoPurchases,
  setStudents,
  setEntitlementModalOpen,
  logAction,
}: {
  student: DemoStudent;
  productId: string;
  examSet: string;
  examStatus: DemoPurchase["examStatus"];
  selectedExamProduct: DemoProduct | null;
  setDemoPurchases: Dispatch<SetStateAction<DemoPurchase[]>>;
  setStudents: (next: DemoStudent[] | ((current: DemoStudent[]) => DemoStudent[])) => void;
  setEntitlementModalOpen: Dispatch<SetStateAction<boolean>>;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
}) {
  if (student.status !== "ใช้งาน") return;
  const username = student.username || student.email.split("@")[0];
  const purchases = readAdminMockPurchases();
  if (
    purchases.some(
      (purchase) =>
        purchase.paymentStatus !== "refunded" &&
        purchase.profileSnapshot.username.toLowerCase() ===
          username.toLowerCase() &&
        purchase.productId === productId &&
        (purchase.examSet || "A") === examSet,
    )
  ) {
    toast.info(
      `${student.name} มีสิทธิ์ ${selectedExamProduct?.name || "ชุดนี้"} อยู่แล้ว`,
    );
    return;
  }
  const [firstName, ...lastNames] = student.name.split(" ");
  const snapshot = {
    username,
    citizenId: "",
    firstName,
    lastName: lastNames.join(" "),
    phone: "",
    email: student.email,
    province: "",
    school: student.school,
    education: student.grade,
  };
  const nextPurchases: DemoPurchase[] = [
    {
      ref: `GRANT-${Date.now()}`,
      productId,
      examSet,
      amount: 0,
      baseAmount: 0,
      payment: "Manual Grant",
      purchasedAt: formatThaiDateTimeValue(new Date()),
      receipt: "สิทธิ์จากผู้ดูแล",
      profileSnapshot: snapshot,
      examStatus,
      attempts: 0,
      paymentStatus: "paid",
    },
    ...purchases,
  ];
  writeAdminMockPurchases(nextPurchases);
  setDemoPurchases(nextPurchases);
  setStudents((current) =>
    current.map((row) =>
      row.id === student.id
        ? { ...row, username, entitlements: row.entitlements + 1 }
        : row,
    ),
  );
  setEntitlementModalOpen(false);
  logAction(
    "เพิ่มสิทธิ์สอบ Manual",
    `${student.id} · ${selectedExamProduct?.name || "TGAT"} ชุด ${examSet} · ${examStatus}`,
  );
}

export function revokeAdminManualEntitlement({
  student,
  productId,
  examSet,
  setDemoPurchases,
  setStudents,
  logAction,
}: {
  student: DemoStudent;
  productId: string;
  examSet: string;
  setDemoPurchases: Dispatch<SetStateAction<DemoPurchase[]>>;
  setStudents: (next: DemoStudent[] | ((current: DemoStudent[]) => DemoStudent[])) => void;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
}) {
  const username = student.username || student.email.split("@")[0];
  const purchases = readAdminMockPurchases();
  const grant = [...purchases]
    .reverse()
    .find(
      (purchase) =>
        (purchase.payment === "Manual Grant" || purchase.ref.startsWith("GRANT-")) &&
        purchase.productId === productId &&
        (purchase.examSet || "A") === examSet &&
        purchase.paymentStatus !== "refunded" &&
        purchase.profileSnapshot.username.toLowerCase() ===
          username.toLowerCase(),
    );
  if (!grant) {
    toast.error("ถอนสิทธิ์ได้เฉพาะสิทธิ์ที่เพิ่มด้วย Manual Grant");
    return;
  }
  const nextPurchases: DemoPurchase[] = purchases.map((purchase) =>
    purchase.ref === grant.ref
      ? { ...purchase, paymentStatus: "refunded" }
      : purchase,
  );
  writeAdminMockPurchases(nextPurchases);
  setDemoPurchases(nextPurchases);
  setStudents((current) =>
    current.map((row) =>
      row.id === student.id
        ? { ...row, entitlements: Math.max(0, row.entitlements - 1) }
        : row,
    ),
  );
  logAction("ถอนสิทธิ์สอบ Manual", `${student.id} · ${grant.ref}`);
}

export function updateAdminMockPurchaseForOrder({
  order,
  status,
  students,
  selectedExamProduct,
  setDemoPurchases,
}: {
  order: DemoOrder;
  status: DemoOrder["status"];
  students: DemoStudent[];
  selectedExamProduct: DemoProduct | null;
  setDemoPurchases: Dispatch<SetStateAction<DemoPurchase[]>>;
}) {
  const purchases = readAdminMockPurchases();
  const linked = purchases.some((purchase) => purchase.orderRef === order.ref || purchase.ref === order.ref);
  if (status === "คืนเงินแล้ว") {
    const next: DemoPurchase[] = purchases.map((purchase) =>
      purchase.orderRef === order.ref || purchase.ref === order.ref
        ? { ...purchase, paymentStatus: "refunded" as const }
        : purchase,
    );
    writeAdminMockPurchases(next);
    setDemoPurchases(next);
    return;
  }
  if (status !== "สำเร็จ" || linked) return;
  const student = students.find((row) => row.name === order.student);
  if (!student) return;
  const [firstName, ...lastNames] = student.name.split(" ");
  const purchase: DemoPurchase = {
    ref: order.ref,
    orderRef: order.ref,
    productId: order.product.toLowerCase().includes("tgat") ? "tgat-full" : selectedExamProduct?.id || "tgat-full",
    examSet: "A",
    amount: order.charged,
    baseAmount: order.base,
    payment: order.method,
    purchasedAt: `${order.day} 12:00`,
    receipt: `ใบเสร็จจำลอง ${order.ref}`,
    profileSnapshot: {
      username: student.username || student.email.split("@")[0],
      citizenId: "",
      firstName,
      lastName: lastNames.join(" "),
      phone: "",
      email: student.email,
      province: "",
      school: student.school,
      education: student.grade,
    },
    examStatus: "available",
    attempts: 0,
    paymentStatus: "paid",
  };
  const next = [purchase, ...purchases];
  writeAdminMockPurchases(next);
  setDemoPurchases(next);
}

export function buildExamSummary({
  product,
  demoPurchases,
  tickets,
  attempts,
  productsOverlap,
}: {
  product: DemoProduct;
  demoPurchases: DemoPurchase[];
  tickets: DemoTicket[];
  attempts: DemoAttempt[];
  productsOverlap: (left: string, right: string) => boolean;
}) {
  const matches = (value: string) =>
    productsOverlap(product.id, value) ||
    value.toLowerCase().includes(product.name.toLowerCase());
  const entitledCount = demoPurchases.filter(
    (purchase) =>
      purchase.paymentStatus !== "refunded" &&
      productsOverlap(product.id, purchase.productId),
  ).length;
  const requestCount = tickets.filter((ticket) =>
    matches(ticket.product),
  ).length;
  const productAttempts = attempts.filter((attempt) =>
    matches(attempt.product),
  );
  const resultCount = productAttempts.filter(
    (attempt) => attempt.status === "ส่งแล้ว" && attempt.score !== "—",
  ).length;
  return {
    entitledCount,
    requestCount,
    attemptCount: productAttempts.length,
    resultCount,
  };
}

export async function saveAdminExamDocument({
  pendingExamFile,
  examProducts,
  selectedExamProductId,
  getManagedExamPlan,
  selectedDocumentPartId,
  activeScreen,
  selectedExamSet,
  selectedExamSetId,
  selectedExamVersion,
  setExamDocuments,
  setExamSets,
  setProducts,
  setPendingExamFile,
  logAction,
}: {
  pendingExamFile: File | null;
  examProducts: DemoProduct[];
  selectedExamProductId: string;
  getManagedExamPlan: (
    productId: string,
    examSet?: string,
    mappedPartIds?: readonly string[],
  ) => ExamPlan;
  selectedDocumentPartId: string;
  activeScreen: string;
  selectedExamSet: DemoExamSet | null | undefined;
  selectedExamSetId: string;
  selectedExamVersion: ExamDocumentVersionSelection;
  setExamDocuments: (
    next: DemoExamDocument[] | ((current: DemoExamDocument[]) => DemoExamDocument[]),
  ) => void;
  setExamSets: (
    next: DemoExamSet[] | ((current: DemoExamSet[]) => DemoExamSet[]),
  ) => void;
  setProducts: (
    next: DemoProduct[] | ((current: DemoProduct[]) => DemoProduct[]),
  ) => void;
  setPendingExamFile: Dispatch<SetStateAction<File | null>>;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
}) {
  if (!pendingExamFile) {
    toast.error("เลือกไฟล์ PDF ก่อนบันทึก");
    return;
  }
  const product = examProducts.find(
    (item) => item.id === selectedExamProductId,
  );
  if (!product) {
    toast.error("เลือกชุดข้อสอบที่ต้องการก่อน");
    return;
  }
  if (!selectedExamSet) {
    toast.error("เลือก Exam Set ก่อนบันทึกเอกสาร");
    return;
  }
  if (selectedExamSet.productId !== product.id) {
    toast.error("Exam Set นี้ยังไม่ได้ผูกกับ Product ที่เลือก");
    return;
  }
  let boundArtifact;
  try {
    const plan = getManagedExamPlan(product.id, selectedExamSet.name, selectedExamSet.sectionIds);
    boundArtifact = await storeExamArtifactForValidatedPart({
      productId: product.id,
      examSetId: selectedExamSetId,
      examSet: { ...selectedExamSet, productId: product.id },
      examVersion: selectedExamVersion,
      plan,
      selectedPartId: selectedDocumentPartId,
    }, async (part) => isLiveWebbAdmin()
      ? uploadAdminExamArtifactApi(pendingExamFile, selectedExamVersion.id, part.id)
      : new IndexedDbExamArtifactStorage().store(pendingExamFile, part.id, pendingExamFile.name));
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Exam Set / Part Mapping ไม่ถูกต้อง");
    return;
  }
  const selectedPart = boundArtifact.part;
  const artifactRef = boundArtifact.artifact;
  const document: DemoExamDocument = {
    id: `DOC-${String(Date.now()).slice(-8)}`,
    productId: product.id,
    examSetId: selectedExamSet.id,
    examVersionId: selectedExamVersion.id,
    trial: activeScreen === "trial-exams",
    productName: product.name,
    examSet: selectedExamSet.name,
    sectionId: selectedPart?.id,
    sectionTitle: selectedPart?.title,
    name: pendingExamFile.name,
    size: pendingExamFile.size,
    status: "รอตรวจ",
    addedAt: formatThaiDateTimeValue(new Date()),
    artifactRef,
  };
  try {
    setExamDocuments((current) => [document, ...current]);
  } catch {
    // The content-addressed Blob remains unreferenced; no publication state is changed.
    try { setExamDocuments((current) => current.filter((item) => item.id !== document.id)); } catch { /* storage remains unavailable */ }
    toast.error("เก็บไฟล์แล้ว แต่บันทึก Metadata ไม่สำเร็จ กรุณาลองบันทึกเอกสารอีกครั้ง");
    return;
  }
  if (activeScreen !== "trial-exams") {
    setExamSets((current) =>
      current.map((set) =>
        set.id === selectedExamSetId
          ? { ...set, contentStatus: "รอตรวจ" }
          : set,
      ),
    );
    setProducts((current) =>
      current.map((row) =>
        row.id === product.id ? { ...row, contentStatus: "รอตรวจ" } : row,
      ),
    );
  }
  setPendingExamFile(null);
  logAction(
    "บันทึกไฟล์ข้อสอบ PDF",
    product.name + " · ชุด " + document.examSet + " · " + document.name,
  );
}

export function saveAdminSolutionDraft({
  event,
  solutionDraft,
  selectedExamProduct,
  selectedExamSetVersion,
  answerKeySetName,
  getManagedExamPlan,
  setSolutions,
  setSolutionDraft,
  logAction,
}: {
  event: FormEvent<HTMLFormElement>;
  solutionDraft: SolutionDraftState | null;
  selectedExamProduct: DemoProduct | null;
  selectedExamSetVersion?: string;
  answerKeySetName: string;
  getManagedExamPlan: (productId: string, examSet?: string) => ExamPlan;
  setSolutions: (
    next: DemoSolution[] | ((current: DemoSolution[]) => DemoSolution[]),
  ) => void;
  setSolutionDraft: Dispatch<SetStateAction<SolutionDraftState | null>>;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
}) {
  event.preventDefault();
  if (!solutionDraft || !selectedExamProduct) return;
  const questionNumber = solutionDraft.questionNumber && !isNaN(Number(solutionDraft.questionNumber))
    ? Number(solutionDraft.questionNumber)
    : undefined;

  if (!solutionDraft.name.trim()) {
    return toast.error("กรอกชื่อสื่อเฉลยก่อนบันทึก");
  }
  if (
    !solutionDraft.id &&
    !solutionDraft.fileSelected &&
    !solutionDraft.videoUrl?.trim()
  ) {
    return toast.error("ระบุลิงก์วิดีโอหรือเลือกไฟล์สื่อเฉลยก่อนบันทึก");
  }
  if (solutionDraft.id) {
    setSolutions((current) =>
      current.map((solution) =>
        solution.id === solutionDraft.id
          ? {
              ...solution,
              name: solutionDraft.name.trim(),
              questionNumber,
              kind: solutionDraft.kind,
              access: solutionDraft.access,
              videoUrl: solutionDraft.videoUrl?.trim() || "",
              duration: solutionDraft.duration,
              summary: solutionDraft.summary,
              tutor: solutionDraft.tutor,
              tutorAvatar: solutionDraft.tutorAvatar || "",
              tutorCredential: solutionDraft.tutorCredential,
              tutorBio: solutionDraft.tutorBio,
              pdfName: solutionDraft.pdfName,
              lineUrl: solutionDraft.lineUrl || "",
              facebookUrl: solutionDraft.facebookUrl || "",
              instagramUrl: solutionDraft.instagramUrl || "",
              tiktokUrl: solutionDraft.tiktokUrl || "",
              youtubeUrl: solutionDraft.youtubeUrl || "",
            }
          : solution,
      ),
    );
    logAction("แก้ไขสื่อเฉลย", solutionDraft.id);
  } else {
    const id = `SOL-${Date.now()}`;
    setSolutions((current) => [
      ...current,
      {
        id,
        name: solutionDraft.name.trim(),
        questionNumber,
        product: `${selectedExamProduct.name} · ชุด ${answerKeySetName}`,
        productId: selectedExamProduct.id,
        examSet: answerKeySetName,
        version: selectedExamSetVersion || selectedExamProduct.version,
        kind: solutionDraft.kind,
        access: solutionDraft.access,
        active: false,
        videoUrl: solutionDraft.videoUrl?.trim() || "",
        duration: solutionDraft.duration,
        summary: solutionDraft.summary,
        tutor: solutionDraft.tutor,
        tutorAvatar: solutionDraft.tutorAvatar || "",
        tutorCredential: solutionDraft.tutorCredential,
        tutorBio: solutionDraft.tutorBio,
        pdfName: solutionDraft.pdfName,
        lineUrl: solutionDraft.lineUrl || "",
        facebookUrl: solutionDraft.facebookUrl || "",
        instagramUrl: solutionDraft.instagramUrl || "",
        tiktokUrl: solutionDraft.tiktokUrl || "",
        youtubeUrl: solutionDraft.youtubeUrl || "",
      },
    ]);
    logAction("เพิ่มสื่อเฉลย", id);
  }
  setSolutionDraft(null);
}

export async function addAdminStudent({
  profile,
  setStudents,
  logAction,
}: {
  profile: import("./student-model").AdminStudentProfile;
  setStudents: (
    next: DemoStudent[] | ((current: DemoStudent[]) => DemoStudent[]),
  ) => void;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
}) {
  const id = `ST-${String(Date.now()).slice(-4)}`;
  const student: DemoStudent = {
    id,
    name: `${profile.firstName} ${profile.lastName}`,
    username: profile.username,
    email: profile.email,
    grade: profile.education,
    school: profile.school,
    joined: new Date().toISOString().slice(0, 10),
    status: "ใช้งาน",
    entitlements: 0,
    citizenId: profile.citizenId,
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: profile.phone,
    province: profile.province,
    education: profile.education,
  };
  setStudents((current) => [student, ...current]);
  logAction("เพิ่มบัญชีผู้เรียน", student.id, "none");
}

export function simulateAdminWebhook({
  dateFilteredOrders,
  setWebhookEvents,
  logAction,
}: {
  dateFilteredOrders: DemoOrder[];
  setWebhookEvents: (
    next: DemoWebhookEvent[] | ((current: DemoWebhookEvent[]) => DemoWebhookEvent[]),
  ) => void;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
}) {
  const order =
    dateFilteredOrders.find((item) => item.status === "รอชำระ") ||
    dateFilteredOrders[0];
  const event: DemoWebhookEvent = {
    id: `EVT-${String(Date.now()).slice(-6)}`,
    order: order?.ref || "CALLBACK-TEST",
    type:
      order?.status === "รอชำระ"
        ? "payment.pending"
        : "payment.callback.test",
    status: "ประมวลผลแล้ว",
    received: formatThaiDateTimeValue(new Date()),
  };
  setWebhookEvents((current) => [event, ...current]);
  logAction("ทดสอบ Webhook Callback", event.order);
}

export function checkAdminPaymentProvider({
  paymentProvider,
  setWebhookEvents,
  logAction,
}: {
  paymentProvider: string;
  setWebhookEvents: (
    next: DemoWebhookEvent[] | ((current: DemoWebhookEvent[]) => DemoWebhookEvent[]),
  ) => void;
  logAction: (action: string, target: string, notice?: "success" | "info" | "none") => void;
}) {
  const event: DemoWebhookEvent = {
    id: `EVT-${String(Date.now()).slice(-6)}`,
    order: "PROVIDER-CHECK",
    type: "provider.connection.checked",
    status: "Payso กำหนดไว้ · ยังไม่เชื่อมต่อจริง",
    received: formatThaiDateTimeValue(new Date()),
  };
  setWebhookEvents((current) => [event, ...current]);
  logAction("ตรวจสถานะผู้ให้บริการชำระเงิน", paymentProvider, "none");
  toast.info("กำหนด Payso ไว้แล้ว · ยังไม่มีการเชื่อมต่อ Provider จริง");
}
