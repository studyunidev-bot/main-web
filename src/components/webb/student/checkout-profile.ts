import type { DemoStudentProfile } from '../demo-store';

/** Copy the checkout owner without carrying account credentials. */
export function checkoutProfileSnapshot(account: DemoStudentProfile): Omit<DemoStudentProfile, 'password'> {
  return { ...(account.id ? { id: account.id } : {}), username: account.username,
    citizenId: account.citizenId, firstName: account.firstName, lastName: account.lastName,
    phone: account.phone, email: account.email, province: account.province,
    school: account.school, education: account.education };
}
