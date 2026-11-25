CREATE TABLE "webb_student_accounts" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "emailNormalized" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webb_student_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "webb_student_accounts_studentId_key" ON "webb_student_accounts"("studentId");
CREATE UNIQUE INDEX "webb_student_accounts_username_key" ON "webb_student_accounts"("username");
CREATE UNIQUE INDEX "webb_student_accounts_emailNormalized_key" ON "webb_student_accounts"("emailNormalized");

ALTER TABLE "webb_student_accounts"
ADD CONSTRAINT "webb_student_accounts_studentId_fkey"
FOREIGN KEY ("studentId") REFERENCES "webb_student_profiles"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
