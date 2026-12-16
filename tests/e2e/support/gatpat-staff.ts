import { expect, type APIRequestContext } from "@playwright/test";

export async function signInGatpatStaff(request: APIRequestContext) {
  const email = process.env.GATPATA_E2E_ADMIN_EMAIL;
  const password = process.env.GATPATA_E2E_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("GAT/PAT UAT staff credentials are required");
  const csrf = await request.get("/api/auth/csrf");
  expect(csrf.ok()).toBe(true);
  const login = await request.post("/api/auth/callback/credentials", { form: {
    email, password, csrfToken: (await csrf.json()).csrfToken, json: "true",
  } });
  expect(login.ok()).toBe(true);
}
