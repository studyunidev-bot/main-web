import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { saveAdminExamPartTutorApi, saveAdminFamilyContentApi } from "../../src/components/webb/admin/webb-admin-api";
import { familyImageBody, readCatalogImagePatch, tutorImageBody } from "../../src/server/webb/catalog-image-upload";
import { stageUploadChunk } from "../../src/server/webb/staged-admin-upload";

test("large tutor and family images round-trip through bounded requests with the original JSON fields", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "webb-catalog-images-"));
  const storageKey = process.env.NODE_ENV === "production" ? "WEBB_UAT_ARTIFACTS_DIR" : "WEBB_DEVELOPMENT_ARTIFACTS_DIR";
  const previous = process.env[storageKey];
  process.env[storageKey] = dir;
  const image = "data:image/webp;base64," + "A".repeat(1_400_000);
  const writes: Record<string, any>[] = [];
  const chunks: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const request = new Request(new URL(url, "http://localhost"), init);
    const path = new URL(request.url).pathname;
    const params = new URL(request.url).searchParams;
    const schema = path.endsWith("/taxonomy") ? familyImageBody : tutorImageBody;
    assert.ok((await request.clone().arrayBuffer()).byteLength < 1024 * 1024);
    if (init.method === "PUT") {
      const upload = schema.parse(Object.fromEntries(params));
      await stageUploadChunk({ ...upload, kind: "catalog-image", scope: [path], userId: "admin" }, Number(params.get("index")), request.body!);
      chunks.push(path);
    } else {
      assert.equal(init.method, "PATCH");
      writes.push(await readCatalogImagePatch(request, "admin", schema));
    }
    return Response.json({ ok: true });
  });
  try {
    const profile = { id: "p", title: "พาร์ท", tutor: "ติวเตอร์", image, bullets: ["", "", ""], education: "", experience: "" };
    await saveAdminExamPartTutorApi("set", "p", profile);
    await saveAdminFamilyContentApi({ id: "family", code: "TGAT", name: "ชื่อใหม่", description: "", position: 0, homeSubtitle: "", homeCoverImage: image });
    assert.equal(chunks.filter((p) => p.endsWith("/taxonomy")).length, 2);
    assert.equal(chunks.filter((p) => p.endsWith("/exam-part-tutors")).length, 2);
    assert.deepEqual(writes[0], { examSetId: "set", partId: "p", profile });
    assert.equal(writes[1].id, "family");
    assert.equal(writes[1].data.homeCoverImage, image);
    assert.equal(writes[1].data.name, "ชื่อใหม่");
    await saveAdminExamPartTutorApi("set", "p", { ...profile, image: "" });
    assert.equal(chunks.length, 4);
    assert.equal(writes[2].profile.image, "");
  } finally {
    if (previous === undefined) delete process.env[storageKey];
    else process.env[storageKey] = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
