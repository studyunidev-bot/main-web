BEGIN;

CREATE TABLE "webb_system_settings" (
  "id" TEXT NOT NULL,
  "settingKey" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "webb_system_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_system_settings_updatedById_fkey" FOREIGN KEY ("updatedById")
    REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "webb_system_settings_settingKey_key" ON "webb_system_settings"("settingKey");
CREATE INDEX "webb_system_settings_updatedById_idx" ON "webb_system_settings"("updatedById");

COMMIT;
