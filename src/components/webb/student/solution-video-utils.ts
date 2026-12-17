export function safeSolutionUrl(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function readSolutionDetails(content: Record<string, unknown>) {
  function text(value: unknown) {
    return typeof value === "string" ? value.trim() : "";
  }
  return {
    summary: text(content.summary),
    duration: text(content.duration),
    tutor: text(content.tutor),
    tutorCredential: text(content.tutorCredential),
    tutorBio: text(content.tutorBio),
    tutorAvatar: text(content.tutorAvatar),
    lineUrl: text(content.lineUrl),
    facebookUrl: text(content.facebookUrl),
    instagramUrl: text(content.instagramUrl),
    tiktokUrl: text(content.tiktokUrl),
    youtubeUrl: text(content.youtubeUrl),
  };
}

const socialChannels = {
  lineUrl: "LINE",
  facebookUrl: "Facebook",
  instagramUrl: "Instagram",
  tiktokUrl: "TikTok",
  youtubeUrl: "YouTube",
} as const;

export function solutionSocialLinks(solution: Partial<Record<keyof typeof socialChannels, string>>) {
  return (Object.keys(socialChannels) as (keyof typeof socialChannels)[]).flatMap((key) => {
    const href = safeSolutionUrl(solution[key]);
    return href ? [{ label: socialChannels[key], href }] : [];
  });
}

export function solutionVideoSource(value: unknown): { kind: "youtube" | "page" | "file"; src: string } | null {
  if (typeof value === "string" && /^\/api\/webb\/student\/solutions\/[0-9a-f-]{36}\/video$/i.test(value)) {
    return { kind: "file", src: value };
  }
  const safeUrl = safeSolutionUrl(value);
  if (!safeUrl) return null;
  const url = new URL(safeUrl);
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "mocktgat04.studyunith.com") return { kind: "page", src: safeUrl };
  if (!["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "youtu.be"].includes(host)) {
    return { kind: "file", src: safeUrl };
  }

  const parts = url.pathname.split("/").filter(Boolean);
  const videoId = host === "youtu.be"
    ? parts[0]
    : url.pathname === "/watch"
      ? url.searchParams.get("v") || undefined
      : ["embed", "shorts", "live"].includes(parts[0] || "") ? parts[1] : undefined;
  if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  return { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${videoId}` };
}
