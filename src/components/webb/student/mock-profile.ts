/** Browser-backed profile and avatar state for the student mockup. */
export function saveProfileDraft(profile: Record<string, FormDataEntryValue | string>): void {
  window.localStorage.setItem("webb-demo-profile", JSON.stringify(profile));
}
export function readAvatar(): string | null {
  return window.localStorage.getItem("webb-demo-avatar");
}
export function saveAvatar(avatar?: string): void {
  if (avatar) window.localStorage.setItem("webb-demo-avatar", avatar);
  else window.localStorage.removeItem("webb-demo-avatar");
}

type PersonalProfile = {
  name: string; citizenId: string; phone: string; email: string;
  province: string; school: string; grade: string;
};
export function saveStudentProfile(
  data: Record<string, FormDataEntryValue>,
  saved: PersonalProfile,
  account: object | null,
): void {
  saveProfileDraft({ ...data, name: saved.name, education: saved.grade });
  if (!account) return;
  const updated = {
      ...account, citizenId: saved.citizenId, firstName: String(data.firstName),
      lastName: String(data.lastName), phone: saved.phone, email: saved.email,
      province: saved.province, school: saved.school, education: saved.grade,
    };
  window.localStorage.setItem("webb-demo-account", JSON.stringify(updated));
}
