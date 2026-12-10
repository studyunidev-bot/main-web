"use client";

import { useState, type Key, type ReactNode } from "react";
import styles from "./WebAAdminTable.module.css";

export type WebAPageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export type WebAAdminColumn<T> = {
  label: string;
  render: (row: T) => ReactNode;
  width?: string;
  className?: string;
};

type Pagination = {
  meta: WebAPageMeta;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
};

const number = new Intl.NumberFormat("th-TH");
const control = "rounded-lg border border-stroke bg-white px-3 py-2 text-sm text-dark disabled:opacity-40 dark:border-stroke-dark dark:bg-dark-2 dark:text-white";

export default function WebAAdminTable<T>({
  caption, rows, columns, getRowKey, pagination, loading = false, emptyMessage = "ไม่พบรายการ",
}: {
  caption: string;
  rows: readonly T[];
  columns: readonly WebAAdminColumn<T>[];
  getRowKey: (row: T) => Key;
  pagination?: Pagination;
  loading?: boolean;
  emptyMessage?: string;
}) {
  const [localPage, setLocalPage] = useState(1);
  const [localSize, setLocalSize] = useState(10);
  const localPageCount = Math.max(1, Math.ceil(rows.length / localSize));
  const { page, pageSize, total, totalPages } = pagination?.meta ?? {
    page: Math.min(localPage, localPageCount), pageSize: localSize, total: rows.length, totalPages: localPageCount,
  };
  const firstIndex = (page - 1) * pageSize;
  const visible = pagination ? rows : rows.slice(firstIndex, firstIndex + pageSize);
  const changePage = pagination?.onPageChange ?? setLocalPage;

  function changeSize(size: number) {
    if (pagination) pagination.onPageSizeChange(size);
    else {
      setLocalSize(size);
      setLocalPage(1);
    }
  }

  return (
    <div className={`${styles.frame} rounded-xl border border-stroke bg-white dark:border-stroke-dark dark:bg-gray-dark`}>
      <table className={`${styles.table} text-left text-sm text-dark dark:text-white`} role="table" aria-label={caption} aria-busy={loading}>
        <colgroup>
          {columns.map(({ label, width }) => <col key={label} style={{ width }} />)}
        </colgroup>
        <thead className="bg-gray-2 text-dark-5 dark:bg-dark-2 dark:text-dark-6" role="rowgroup">
          <tr role="row">
            {columns.map(({ label }) => <th key={label} scope="col" role="columnheader" className="px-3 py-2.5 text-xs font-semibold">{label}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {visible.map((row) => (
            <tr key={getRowKey(row)} role="row" className="border-t border-stroke dark:border-stroke-dark">
              {columns.map(({ label, className, render }) => (
                <td key={label} role="cell" className={className}>
                  <span aria-hidden="true" className={`${styles.label} text-xs font-semibold text-dark-5 dark:text-dark-6`}>{label}</span>
                  <div className={styles.value}>{render(row)}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {visible.length === 0 && (
        <p role="status" className="border-t border-stroke px-3 py-6 text-center text-sm text-dark-5 dark:border-stroke-dark dark:text-dark-6">
          {loading ? "กำลังโหลดรายการ…" : emptyMessage}
        </p>
      )}
      <nav aria-label={`เปลี่ยนหน้าตาราง ${caption}`} className="flex flex-wrap items-center justify-between gap-3 border-t border-stroke p-3 text-sm text-dark-5 dark:border-stroke-dark dark:text-dark-6">
        <p aria-live="polite" className="tabular-nums">
          {visible.length ? `${number.format(firstIndex + 1)}–${number.format(firstIndex + visible.length)} จาก ${number.format(total)} รายการ` : `${number.format(total)} รายการ`}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label className="flex items-center gap-2">
            <span>รายการต่อหน้า</span>
            <select value={pageSize} onChange={(event) => changeSize(Number(event.target.value))} className={control}>
              {[10, 20, 50].map((size) => <option key={size} value={size}>{number.format(size)}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={control} disabled={page <= 1 || loading} onClick={() => changePage(Math.min(page - 1, totalPages))}>ก่อนหน้า</button>
            <span className="tabular-nums">หน้า {number.format(page)} / {number.format(totalPages)}</span>
            <button type="button" className={control} disabled={page >= totalPages || loading} onClick={() => changePage(page + 1)}>ถัดไป</button>
          </div>
        </div>
      </nav>
    </div>
  );
}
