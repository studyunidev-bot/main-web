export type PublicHomeTutor = {
  id: string;
  title: string;
  position: number;
  tutor: string;
  image: string;
  bullets: string[];
  education: string;
  experience: string;
};

export type PublicHomeSubject = {
  id: string;
  code: string;
  name: string;
  durationMinutes?: number | null;
  questionCount?: number | null;
  group: { id: string; code: string; name: string; position: number; rootSubjectId?: string } | null;
};

export type PublicHomeFamily = {
  id: string;
  code: string;
  name: string;
  homeSubtitle: string;
  description: string;
  homeCoverImage: string;
  position: number;
  durationMinutes?: number | null;
  purchaseDisplay: { durationMinutes: number | null; questionCount: number } | null;
  subjects: PublicHomeSubject[];
  saleOpenSetCount: number;
  saleAvailable: boolean;
  sets: {
    id: string;
    code: string;
    name: string;
    position: number;
    subjectId: string | null;
    subjectName: string | null;
    subjectGroupName: string | null;
    saleOpen: boolean;
    saleAvailable: boolean;
    durationMinutes: number | null;
    price: number | null;
    packages: { id: string; code: string; name: string; description: string; price: number; saleOpen: boolean; saleAvailable: boolean; parts: string[] }[];
    parts: { id: string; title: string; position: number; tutor: PublicHomeTutor | null }[];
  }[];
};

export async function fetchPublicHomeCatalog(family?: string, { includeTutors = true }: { includeTutors?: boolean | "names" } = {}): Promise<{ ok: true; data: PublicHomeFamily[] } | { ok: false }> {
  try {
    const query = new URLSearchParams({ imageUrls: "1" });
    if (family) query.set("family", family);
    if (!includeTutors) query.set("includeTutors", "0");
    if (includeTutors === "names") query.set("includeTutors", "names");
    const response = await fetch(`/api/webb/home-catalog${query.size ? `?${query}` : ""}`, { cache: "no-store" });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.ok !== true || !Array.isArray(result.data)) return { ok: false };
    return { ok: true, data: result.data as PublicHomeFamily[] };
  } catch {
    return { ok: false };
  }
}
