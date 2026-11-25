import type { DemoStudentProfile, DemoPurchase, DemoRankingResult } from '../demo-store';
import type { DemoStudent } from './admin-types';
import type { ResultOverviewRow } from './admin-domain-types';

export function projectStudents(fixtures: DemoStudent[], profiles: DemoStudentProfile[], purchases: DemoPurchase[]): DemoStudent[] {
  const seen = new Set<string>();
  const rows = profiles.flatMap((profile): DemoStudent[] => {
    if (!profile.id || seen.has(profile.id)) return [];
    seen.add(profile.id);
    return [{ id: profile.id, name: `${profile.firstName} ${profile.lastName}`.trim(), username: profile.username,
      email: profile.email, grade: profile.education, school: profile.school, joined: '—', status: 'ใช้งาน',
      entitlements: purchases.filter((purchase) => purchase.studentId === profile.id && purchase.paymentStatus !== 'refunded').length }];
  });
  return [...fixtures.filter((row) => !seen.has(row.id)), ...rows];
}
export function projectResults(fixtures: ResultOverviewRow[], results: DemoRankingResult[], profiles: DemoStudentProfile[]): ResultOverviewRow[] {
  const seen = new Set<string>();
  const rows = results.flatMap((result): ResultOverviewRow[] => {
    if (!result.attemptId || seen.has(result.attemptId)) return [];
    seen.add(result.attemptId);
    const profile = profiles.find((item) => item.id === result.studentId);
    return [{ id: result.attemptId, student: result.student, citizenId: profile?.citizenId || '—', grade: result.grade,
      school: profile?.school || '—', province: result.province, submittedAt: new Date(result.submittedAt).toLocaleString('th-TH'),
      duration: '—', rank: 0, rankTotal: 0, product: result.productId, packageName: result.version, set: result.examSet || 'A',
      total: result.score, tgat1: result.productId === 'tgat1' ? result.score : 0,
      tgat2: result.productId === 'tgat2' ? result.score : 0, tgat3: result.productId === 'tgat3' ? result.score : 0, status: 'ส่งแล้ว' }];
  });
  return [...fixtures.filter((row) => !seen.has(row.id)), ...rows];
}
