import type { APIRequestContext } from "@playwright/test";
import { randomBytes, randomInt } from "node:crypto";

export async function registerFreshStudent(request: APIRequestContext, baseURL: string) {
  const suffix = Date.now().toString(36) + randomBytes(4).toString("hex");
  const username = `e2e_${suffix}`;
  const password = randomBytes(24).toString("base64url");
  const citizenId = `9${Date.now().toString().slice(-8)}${randomInt(1000, 10000)}`;
  const email = `${username}@example.invalid`;
  const origin = new URL(baseURL).origin;

  const registration = await request.post(`${baseURL}/api/webb/auth/student/register`, {
    headers: { origin },
    data: {
      username, password, citizenId, firstName: "Codex", lastName: "E2E", email, phone: "0812345678",
      province: "กรุงเทพมหานคร", school: "โรงเรียนทดสอบ", education: "มัธยมศึกษาปีที่ 4", termsAccepted: true,
    },
  });
  if (registration.status() !== 201) {
    throw new Error(`Fresh Student registration failed with HTTP ${registration.status()}`);
  }

  const login = await request.post(`${baseURL}/api/webb/auth/student/login`, {
    headers: { origin },
    data: { identifier: username, password },
  });
  if (login.status() !== 200) {
    throw new Error(`Fresh Student login failed with HTTP ${login.status()}`);
  }
  return { username, password, citizenId, email };
}
