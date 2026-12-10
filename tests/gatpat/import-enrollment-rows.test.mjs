import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import ExcelJS from 'exceljs';
import imports from '../../src/server/gatpat/imports.service.ts';

const { ImportsService } = imports;

async function readEnrollmentFile(path, sourceType = 'SIMULATED_EXCEL') {
  const service = Object.create(ImportsService.prototype);
  const enrollmentRows = [];
  Object.assign(service, {
    batchSize: 250,
    logger: { log: () => {} },
    prisma: {
      importFile: { create: async () => ({ id: 'test-import' }), update: async () => {} },
    },
    async flushEnrollmentBatch(batch) {
      enrollmentRows.push(...batch.map(({ row }) => row));
      return {
        processedCount: batch.length,
        unresolvedLocationCount: 0,
        errors: [],
        importedStudentIds: [],
        importedEnrollmentRounds: [],
      };
    },
  });
  const summary = await service.importEnrollments({
    file: { path, originalname: path, filename: 'test-workbook' },
    academicYear: 2569,
    round: 'AFTERNOON',
    sourceType,
  });
  return { enrollmentRows, summary };
}

test('template rows never reach the enrollment batch in XLSX or CSV', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'gatpat-template-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const rows = [
    ['ลำดับ', 'nationalId', 'ชื่อ', 'นามสกุล', 'สนามสอบที่', 'รอบการสอบ', 'วันที่', 'จังหวัด', 'tgat', 'ชื่อเต็มเดิม'],
    ['', '', '', '', 1, 'รอบบ่าย กระดาษ', '', '', ''],
    [123456, '', '', '', 'มหาวิทยาลัย ทดสอบ', 'รอบบ่าย กระดาษ', '11/12/2569', 'กรุงเทพมหานคร', ''],
    [3, '', 'สมมติ', 'ตัวอย่าง', 1, 'รอบบ่าย กระดาษ', '', '', ''],
    [4, '', '', '', 1, 'รอบบ่าย กระดาษ', '', '', 0],
    [5, '', 'ไม่ทราบนามสกุล', '', 1, 'รอบบ่าย กระดาษ', '', '', ''],
    [6, 'TEST-1001', 'ผู้สมัคร', '', 1, 'รอบบ่าย กระดาษ', '', '', ''],
    [7, '', '', '', 1, 'รอบบ่าย กระดาษ', '', '', '', 'ชื่อเก่า ตัวอย่าง'],
  ];
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Enrollments').addRows(rows);
  const xlsxPath = join(dir, 'input.xlsx');
  const csvPath = join(dir, 'input.csv');
  await workbook.xlsx.writeFile(xlsxPath);
  await writeFile(csvPath, rows.map((row) => row.join(',')).join('\n'));

  for (const path of [xlsxPath, csvPath]) {
    const { enrollmentRows, summary } = await readEnrollmentFile(path);
    assert.deepEqual(enrollmentRows.map((row) => row.firstNameTh), ['สมมติ', 'ผู้สมัคร', 'ชื่อเก่า']);
    assert.match(enrollmentRows[0].nationalId, /^__NAME__:/);
    assert.equal(enrollmentRows[1].lastNameTh, '-');
    assert.match(enrollmentRows[2].nationalId, /^__NAME__:/);
    assert.equal(summary.rowCount, 5);
    assert.equal(summary.successCount, 3);
    assert.equal(summary.failedCount, 2);
    assert.match(summary.warnings.join('\n'), /ข้าม 2 แถว/);
  }
});

const workbookDir = process.env.GATPAT_IMPORT_WORKBOOK_DIR;
test('private source workbooks skip venue and round rows with blank identity and scores', { skip: !workbookDir }, async () => {
  const cases = [
    ['file-1.xlsx', 'SIMULATED_EXCEL', 9742, 0, 1],
    ['file-2.xlsx', 'SIMULATED_EXCEL', 9730, 1, 277],
    ['file-4.xlsx', 'ONSITE_EXCEL', 4871, 2, 145],
    ['file-5.xlsx', 'ONSITE_EXCEL', 4839, 0, 0],
  ];
  for (const [name, source, expected, invalid, skipped] of cases) {
    const { summary } = await readEnrollmentFile(join(workbookDir, name), source);
    assert.equal(summary.rowCount, expected + invalid, name);
    assert.equal(summary.successCount, expected, name);
    assert.equal(summary.failedCount, invalid, name);
    if (skipped) assert.match(summary.warnings.join('\n'), new RegExp(`ข้าม ${skipped} แถว`), name);
  }
});
