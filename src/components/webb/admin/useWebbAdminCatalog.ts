"use client";

import { useInputsChanged } from "@/hooks/use-inputs-changed";
import { useLayoutEffect } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import type { DemoExamSet, DemoProduct } from "./admin-domain-types";
import {
  createAdminCatalogEntryApi,
  createAdminTrialExamApi,
  deleteAdminCatalogEntryApi,
  deleteAdminTrialExamApi,
  fetchAdminCatalogApi,
  isLiveWebbAdmin,
  setAdminTrialExamStatusApi,
  trialExamRenamedEvent,
  type RenamedTrialExam,
  type AdminTrialExamCreateInput,
  type AdminTrialExamStatusChange,
  updateAdminCatalogEntryApi,
} from "./webb-admin-api";

type Setter<T> = (next: T | ((current: T) => T)) => void;
type NewAdminProduct = Omit<DemoProduct, "id"> & {
  id: string;
  familyId?: string | null;
  subjectId?: string | null;
  position?: number;
  offerPosition?: number;
};

const catalogEntryKey = (product: DemoProduct) => `${product.id}:${product.offerId || ""}:${product.examSetId || ""}`;

export function useWebbAdminCatalog({
  setProducts,
  setExamSets,
  enabled = true,
}: {
  setProducts: Setter<DemoProduct[]>;
  setExamSets: Setter<DemoExamSet[]>;
  enabled?: boolean;
}) {
  const live = isLiveWebbAdmin();
  const liveIds = useRef(new Set<string>());
  const pending = useRef(new Map<string, DemoProduct>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const queues = useRef(new Map<string, Promise<void>>());
  const productsSetter = useRef(setProducts);
  const examSetsSetter = useRef(setExamSets);
  useLayoutEffect(() => { productsSetter.current = setProducts; }, [setProducts]);
  useLayoutEffect(() => { examSetsSetter.current = setExamSets; }, [setExamSets]);
  const [ready, setReady] = useState(!live || !enabled);
  const [error, setError] = useState("");

  const reloadCatalog = useCallback(async () => {
    const result = await fetchAdminCatalogApi();
    const products = result.data?.products;
    const examSets = result.data?.examSets;
    if (!Array.isArray(products) || !Array.isArray(examSets)) throw new Error("Invalid WebB Admin catalog response");
    liveIds.current = new Set(products.map((product: DemoProduct) => product.id));
    productsSetter.current(products as DemoProduct[]);
    examSetsSetter.current(examSets as DemoExamSet[]);
  }, []);

  if (useInputsChanged(live, enabled, reloadCatalog) && (live && enabled)) {
    setError("");
  }
  useEffect(() => {
    if (!live || !enabled) return;
    let active = true;

    void reloadCatalog().catch((error) => {
      if (!active) return;
      liveIds.current.clear();
      productsSetter.current([]);
      examSetsSetter.current([]);
      const message = error instanceof Error ? error.message : "โหลดข้อมูลสินค้า WebB ไม่สำเร็จ";
      setError(message);
      toast.error(message);
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, [live, enabled, reloadCatalog]);

  useEffect(() => {
    if (!live || !enabled) return;
    function syncTrialName(event: Event) {
      const { id, name } = (event as CustomEvent<RenamedTrialExam>).detail;
      productsSetter.current((products) => products.map((product) =>
        product.offerId === id ? { ...product, name } : product,
      ));
    }
    window.addEventListener(trialExamRenamedEvent, syncTrialName);
    return () => window.removeEventListener(trialExamRenamedEvent, syncTrialName);
  }, [live, enabled]);

  const updateProduct = useCallback((product: DemoProduct) => {
    const entryKey = catalogEntryKey(product);
    setProducts((current) => current.map((item) => catalogEntryKey(item) === entryKey ? product : item));
    if (!live || !liveIds.current.has(product.id)) return;
    pending.current.set(entryKey, product);
    const existing = timers.current.get(entryKey);
    if (existing) clearTimeout(existing);
    timers.current.set(entryKey, setTimeout(() => {
      const current = pending.current.get(entryKey);
      if (!current) return;
      pending.current.delete(entryKey);
      timers.current.delete(entryKey);
      const previous = queues.current.get(entryKey) ?? Promise.resolve();
      const next = previous.catch(() => undefined).then(() => updateAdminCatalogEntryApi(current)).then(() => undefined);
      queues.current.set(entryKey, next);
      void next.catch((error) => {
        toast.error(error instanceof Error ? error.message : "บันทึกข้อมูลสินค้า WebB ไม่สำเร็จ");
        void reloadCatalog().catch(() => undefined);
      }).finally(() => {
        if (queues.current.get(entryKey) === next) queues.current.delete(entryKey);
      });
    }, 450));
  }, [live, reloadCatalog, setProducts]);

  const createProduct = useCallback(async (product: NewAdminProduct) => {
    if (!live) return null;
    const id = product.id;
    const result = await createAdminCatalogEntryApi({ ...product, id, examSetName: product.examSetName || "A" });
    const savedProduct = (result.data?.products as DemoProduct[] | undefined)?.find((item) => item.id === id);
    const savedSet = (result.data?.examSets as DemoExamSet[] | undefined)?.find((item) => item.productId === id);
    if (!savedProduct || !savedSet) throw new Error("บันทึกแล้วแต่โหลดข้อมูล Product/Offer/Set กลับมาไม่ครบ");
    liveIds.current.add(id);
    setProducts((current) => [...current.filter((item) => !(item.id === id && item.offerId === savedProduct.offerId && item.examSetId === savedProduct.examSetId)), savedProduct]);
    setExamSets((current) => [...current.filter((item) => item.id !== savedSet.id), savedSet]);
    return savedProduct;
  }, [live, setExamSets, setProducts]);

  const deleteProduct = useCallback(async (product: DemoProduct) => {
    if (!live || !product.offerId || !product.examSetId) throw new Error("รายการนี้ไม่มีตัวอ้างอิง Catalog สำหรับลบจากระบบจริง");
    if (product.trial) await deleteAdminTrialExamApi(product.offerId, product.examSetId);
    else await deleteAdminCatalogEntryApi({ productId: product.id, offerId: product.offerId, examSetId: product.examSetId });
    await reloadCatalog();
  }, [live, reloadCatalog]);

  const createTrialOffering = useCallback(async (input: AdminTrialExamCreateInput) => {
    if (!live) throw new Error("สร้างชุดทดลองได้เมื่อเชื่อมต่อ WebB API เท่านั้น");
    const result = await createAdminTrialExamApi(input);
    await reloadCatalog();
    return result.data;
  }, [live, reloadCatalog]);

  const setTrialOfferingStatus = useCallback(async (product: DemoProduct, status: AdminTrialExamStatusChange) => {
    if (!live || !product.offerId) throw new Error("ชุดทดลองนี้ไม่มี Offer ID จากระบบจริง");
    await setAdminTrialExamStatusApi(product.offerId, status, product.examSetId);
    await reloadCatalog();
  }, [live, reloadCatalog]);

  return { live, ready, error, updateProduct, createProduct, deleteProduct, createTrialOffering, setTrialOfferingStatus };
}
