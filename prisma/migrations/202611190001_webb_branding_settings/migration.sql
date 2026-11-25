INSERT INTO "webb_system_settings" ("id", "settingKey", "value", "updatedById", "updatedAt")
SELECT 'webb-branding-settings', 'branding', jsonb_build_object(
  'companyName', 'บริษัท เรียนต่อมหาลัย จำกัด',
  'companyDescription', 'STUDYUNI MOCK EXAM ระบบข้อสอบจำลองเสมือนจริงสำหรับการเตรียมความพร้อมและทดสอบความรู้',
  'logo', ''
), "updatedById", CURRENT_TIMESTAMP
FROM "webb_system_settings"
WHERE "settingKey" = 'social'
ON CONFLICT ("settingKey") DO NOTHING;
