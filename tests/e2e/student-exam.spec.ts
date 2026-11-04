import { test, expect } from '@playwright/test';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.e2e.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const baseURL = process.env.WEBB_E2E_BASE_URL || 'http://localhost:3003';
const studentUsername = process.env.WEBB_E2E_STUDENT_USERNAME || '';
const studentPassword = process.env.WEBB_E2E_STUDENT_PASSWORD || '';

test.describe('Task 8: Paid Exam Attempt, Submit, Scoring, Results E2E', () => {
  test('Attempt start, reconnect, save, submit, scoring, and history verification', async ({ request }) => {
    // 1. Student Login
    const loginRes = await request.post(`${baseURL}/api/webb/auth/student/login`, {
      headers: { origin: baseURL },
      data: { identifier: studentUsername, password: studentPassword },
    });
    expect(loginRes.status()).toBe(200);

    // 2. Fetch available entitlement (or create one if needed)
    let entitlementsRes = await request.get(`${baseURL}/api/webb/exam/entitlements`);
    let entitlements = (await entitlementsRes.json()).data || [];
    let availablePurchase = entitlements.find((p: any) => p.examStatus === 'available');

    if (!availablePurchase) {
      // Buy one via checkout
      const catalogRes = await request.get(`${baseURL}/api/webb/catalog`);
      const catalog = (await catalogRes.json()).data;
      const purchasable = catalog.find((c: any) => c.readiness.purchasable);
      expect(purchasable).toBeTruthy();

      const orderRes = await request.post(`${baseURL}/api/webb/orders`, {
        headers: { origin: baseURL, 'idempotency-key': `exam-flow-${Date.now()}` },
        data: { items: [{ offerId: purchasable.offer.id, examSetId: purchasable.examSet.id }] },
      });
      const order = (await orderRes.json()).data;
      await request.post(`${baseURL}/api/webb/orders/${order.id}/pay`, {
        headers: { origin: baseURL },
        data: { outcome: 'success' },
      });

      entitlementsRes = await request.get(`${baseURL}/api/webb/exam/entitlements`);
      entitlements = (await entitlementsRes.json()).data || [];
      availablePurchase = entitlements.find((p: any) => p.examStatus === 'available');
    }
    expect(availablePurchase).toBeTruthy();
    const purchaseId = availablePurchase.id;
    console.log(`Using available purchaseId: ${purchaseId}`);

    // 3. Start Exam Attempt
    const startRes = await request.post(`${baseURL}/api/webb/exam/attempts`, {
      headers: { origin: baseURL },
      data: { purchaseId },
    });
    expect(startRes.status()).toBe(201);
    const startBody = await startRes.json();
    expect(startBody.ok).toBe(true);
    const attempt = startBody.data.attempt;
    const attemptId = attempt.id;
    expect(attemptId).toBeTruthy();
    expect(attempt.status).toBe('in_progress');
    console.log(`Exam attempt started: id=${attemptId}, duration=${attempt.durationSeconds}s`);

    // 4. Reconnect: GET attempt
    const getAttemptRes = await request.get(`${baseURL}/api/webb/exam/attempts/${attemptId}`);
    expect(getAttemptRes.status()).toBe(200);
    const getAttemptBody = await getAttemptRes.json();
    expect(getAttemptBody.data.attempt.id).toBe(attemptId);
    expect(getAttemptBody.data.attempt.status).toBe('in_progress');

    // 5. Save answers (PATCH)
    const questions = startBody.data.exam.questions;
    expect(questions.length).toBeGreaterThan(0);
    const q1 = questions[0];
    const answersPayload = { [q1.id]: '1' }; // Choice 1 is 'alleviate'

    const patchRes = await request.patch(`${baseURL}/api/webb/exam/attempts/${attemptId}`, {
      headers: { origin: baseURL },
      data: {
        expectedUpdatedAt: getAttemptBody.data.attempt.updatedAt,
        answers: answersPayload,
      },
    });
    expect(patchRes.status()).toBe(200);

    // 6. Submit Exam
    const submitRes = await request.post(`${baseURL}/api/webb/exam/attempts/${attemptId}/submit`, {
      headers: { origin: baseURL },
      data: { answers: answersPayload },
    });
    expect(submitRes.status()).toBe(200);
    const submitBody = await submitRes.json();
    console.log('submitBody.data:', JSON.stringify(submitBody.data));
    expect(submitBody.ok).toBe(true);
    expect(submitBody.data?.totalScore !== undefined).toBe(true);
    console.log(`Exam submitted successfully: totalScore=${submitBody.data.totalScore}/${submitBody.data.maxScore}`);

    // 7. Double-submit idempotency
    const replaySubmitRes = await request.post(`${baseURL}/api/webb/exam/attempts/${attemptId}/submit`, {
      headers: { origin: baseURL },
      data: { answers: answersPayload },
    });
    expect(replaySubmitRes.status()).toBe(200);
    const replaySubmitBody = await replaySubmitRes.json();
    expect(replaySubmitBody.ok).toBe(true);
    expect(replaySubmitBody.replayed).toBe(true);
    expect(replaySubmitBody.data.id).toBe(submitBody.data.id);
    console.log(`Double-submit idempotency verified: returned same result ${submitBody.data.id}`);

    // 8. Results history check
    const resultsRes = await request.get(`${baseURL}/api/webb/student/results`);
    expect(resultsRes.status()).toBe(200);
    const resultsBody = await resultsRes.json();
    expect(resultsBody.ok).toBe(true);
    const foundResult = resultsBody.data.find((r: any) => r.id === submitBody.data.id);
    expect(foundResult).toBeTruthy();
    console.log(`Result verified in history: resultId=${foundResult.id}, score=${foundResult.score ?? foundResult.totalScore}`);
  });
});
