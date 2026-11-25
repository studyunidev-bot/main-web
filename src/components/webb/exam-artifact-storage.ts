import type { ExamArtifactRef } from "./student/exam-version-contract";
import { createExamArtifactRef, sha256ArrayBuffer } from "./exam-artifact-core.mjs";
export { createExamArtifactRef } from "./exam-artifact-core.mjs";

export type StoredExamArtifact = Readonly<{
  ref: ExamArtifactRef;
  bytes: Blob;
  mimeType: string;
}>;

export interface ExamArtifactStorage {
  store(file: Blob, partId: string, fileName?: string): Promise<ExamArtifactRef>;
  read(ref: ExamArtifactRef): Promise<Blob | null>;
}

const DATABASE_NAME = "webb-exam-artifacts-v1";
const STORE_NAME = "immutable-artifacts";
function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "ref.id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("เปิด Development Artifact Storage ไม่สำเร็จ"));
  });
}

/** Browser IndexedDB storage for local development only; not a production object store. */
export class IndexedDbExamArtifactStorage implements ExamArtifactStorage {
  private readonly factory: IDBFactory;

  constructor(factory: IDBFactory = globalThis.indexedDB) {
    if (!factory) throw new Error("IndexedDB ไม่พร้อมใช้งานใน Environment นี้");
    this.factory = factory;
  }

  async store(file: Blob, partId: string, fileName?: string): Promise<ExamArtifactRef> {
    const ref = await createExamArtifactRef(file, partId, fileName);
    const database = await openDatabase(this.factory);
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      const existing = store.get(ref.id);
      existing.onsuccess = () => {
        if (existing.result) {
          if (existing.result.ref.sha256 !== ref.sha256) {
            transaction.abort();
            reject(new Error("Artifact ID ชนกับเนื้อหาอื่น"));
          }
          return;
        }
        store.add({ ref, bytes: file.slice(0, file.size, file.type), mimeType: file.type } satisfies StoredExamArtifact);
      };
      existing.onerror = () => reject(existing.error || new Error("อ่าน Artifact เดิมไม่สำเร็จ"));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error("บันทึก Artifact ไม่สำเร็จ"));
      transaction.onabort = () => reject(transaction.error || new Error("ยกเลิกการบันทึก Artifact"));
    }).finally(() => database.close());
    return ref;
  }

  async read(ref: ExamArtifactRef): Promise<Blob | null> {
    const database = await openDatabase(this.factory);
    const record = await new Promise<StoredExamArtifact | undefined>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(ref.id);
      request.onsuccess = () => resolve(request.result as StoredExamArtifact | undefined);
      request.onerror = () => reject(request.error || new Error("อ่าน Artifact ไม่สำเร็จ"));
    }).finally(() => database.close());
    if (!record || record.ref.objectVersion !== ref.objectVersion || record.ref.sha256 !== ref.sha256) return null;
    if (await sha256ArrayBuffer(await record.bytes.arrayBuffer()) !== ref.sha256) return null;
    return record.bytes;
  }
}
