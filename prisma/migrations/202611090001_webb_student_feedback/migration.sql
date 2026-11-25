CREATE TABLE "webb_student_feedback" (
  "id" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "kind" VARCHAR(80) NOT NULL,
  "message" VARCHAR(4000) NOT NULL,
  "pageUrl" VARCHAR(2048) NOT NULL,
  "userAgent" VARCHAR(512) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webb_student_feedback_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webb_student_feedback_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "webb_student_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "webb_student_feedback_studentId_createdAt_idx" ON "webb_student_feedback"("studentId", "createdAt");
