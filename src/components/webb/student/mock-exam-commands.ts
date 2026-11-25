import { withMockBusinessLock } from "../mock-business-lock";
import { addDemoEmail, calculateDemoScore, readDemoAccount, readSavedExamAttempt, recordDemoRankingResult, setPurchaseExamStatusUnlocked, updateAdminAttempt } from "../demo-store";
import { clearExamState, saveExamAttempt } from "./mock-exam-state";
import { createExamCommands } from "./exam-commands";

const commands = createExamCommands({
  readAttempt: readSavedExamAttempt,
  saveAttempt: saveExamAttempt, clearState: clearExamState, score: calculateDemoScore,
  setPurchaseStatus: setPurchaseExamStatusUnlocked, updateAdmin: updateAdminAttempt,
  recordRanking: recordDemoRankingResult, currentEmail: () => readDemoAccount()?.email,
  email: addDemoEmail,
});

export const mockExamCommands = {
 startAuthorized: (...args: Parameters<typeof commands.startAuthorized>) => withMockBusinessLock(() => commands.startAuthorized(...args)),
 finish: (...args: Parameters<typeof commands.finish>) => withMockBusinessLock(() => commands.finish(...args)),
};
