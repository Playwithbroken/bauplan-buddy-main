export type JournalDraft = {
  summary: string;
  weather: string;
  crewCount: number;
  shift: string;
  signature: string | null;
};

export type IssueSeverity = "low" | "medium" | "high" | "critical";

export type IssueDraft = {
  title: string;
  project: string;
  location: string;
  severity: IssueSeverity;
  description: string;
};

type BuildJournalEntryInput = {
  attachmentCount: number;
  author: string;
  draft: JournalDraft;
  isOnline: boolean;
};

type BuildIssueReportInput = {
  currentLocation: { lat: number; lng: number } | null;
  draft: IssueDraft;
  isOnline: boolean;
};

export const createInitialJournalDraft = (
  defaultWeather: string,
  defaultShift: string,
): JournalDraft => ({
  summary: "",
  weather: defaultWeather,
  crewCount: 10,
  shift: defaultShift,
  signature: null,
});

export const createInitialIssueDraft = (): IssueDraft => ({
  title: "",
  project: "",
  location: "",
  severity: "high",
  description: "",
});

export const resetJournalDraft = (draft: JournalDraft): JournalDraft => ({
  ...draft,
  summary: "",
  signature: null,
});

export const buildJournalEntry = ({
  attachmentCount,
  author,
  draft,
  isOnline,
}: BuildJournalEntryInput) => ({
  id: `journal-${Date.now()}`,
  date: new Date().toISOString(),
  author,
  shift: draft.shift,
  summary: draft.summary.trim(),
  weather: draft.weather,
  crewCount: draft.crewCount,
  attachments: attachmentCount,
  synced: isOnline,
  signature: draft.signature,
});

export const buildIssueReport = ({
  currentLocation,
  draft,
  isOnline,
}: BuildIssueReportInput) => ({
  id: `issue-${Date.now()}`,
  title: draft.title.trim(),
  project: draft.project.trim() || "Allgemein",
  location:
    draft.location.trim() ||
    (currentLocation
      ? `GPS ${currentLocation.lat.toFixed(3)}, ${currentLocation.lng.toFixed(3)}`
      : "Ort wird nachgereicht"),
  severity: draft.severity,
  status: "open" as const,
  reportedAt: new Date().toISOString(),
  description: draft.description.trim(),
  synced: isOnline,
});
