import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  buildIssueReport,
  buildJournalEntry,
  createInitialIssueDraft,
  createInitialJournalDraft,
  resetJournalDraft,
  type IssueDraft,
  type IssueSeverity,
  type JournalDraft,
} from "@/components/field/fieldWorkerForms";

export type IssueStatus = "open" | "in-progress" | "resolved";

export interface JournalEntry {
  id: string;
  date: string;
  author: string;
  shift: string;
  summary: string;
  weather: string;
  crewCount: number;
  attachments: number;
  synced: boolean;
  signature?: string | null;
}

export interface IssueReport {
  id: string;
  title: string;
  project: string;
  location: string;
  severity: IssueSeverity;
  status: IssueStatus;
  reportedAt: string;
  description: string;
  synced: boolean;
}

export interface CommunicationEvent {
  id: string;
  type: "alert" | "update" | "delivery" | "safety";
  title: string;
  message: string;
  timestamp: string;
  channel: "Teams" | "Email" | "SMS" | "App";
  actor: string;
  relatedProject?: string;
}

type TodayTask = {
  id: string;
  title: string;
  project: string;
  priority: string;
  status: string;
  deadline: string;
  location: string;
  description: string;
  equipment: string[];
  estimatedTime: string;
};

type QuickAction = {
  id: string;
  iconName: "Camera" | "FileText" | "AlertTriangle" | "MapPin";
  label: string;
  color: string;
};

const toIsoMinutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60 * 1000).toISOString();

const INITIAL_JOURNAL_ENTRIES: JournalEntry[] = [
  {
    id: "journal-001",
    date: toIsoMinutesAgo(180),
    author: "Team Nord",
    shift: "Fruehschicht",
    summary:
      "Fundamentbeton wurde abgenommen, Schalung nachgearbeitet und Materiallieferung dokumentiert.",
    weather: "Bewoelkt 18 deg C",
    crewCount: 11,
    attachments: 3,
    synced: true,
  },
  {
    id: "journal-002",
    date: toIsoMinutesAgo(540),
    author: "Team West",
    shift: "Spaetschicht",
    summary:
      "Sicherheitsbegehung abgeschlossen, Beleuchtung fuer Nachtschicht vorbereitet und Werkzeuge inventarisiert.",
    weather: "Leichter Regen 16 deg C",
    crewCount: 7,
    attachments: 1,
    synced: true,
  },
];

const INITIAL_ISSUE_REPORTS: IssueReport[] = [
  {
    id: "issue-001",
    title: "Absicherung Geruest",
    project: "Wohnhaus Muenchen",
    location: "Bauabschnitt A  -  Ebene 2",
    severity: "high",
    status: "in-progress",
    reportedAt: toIsoMinutesAgo(95),
    description:
      "Geruestverschraubung geloest. Bereich wurde gesperrt, Ersatzmaterial angefordert.",
    synced: true,
  },
  {
    id: "issue-002",
    title: "Materialabweichung Stahltraeger",
    project: "Buerogebaeude Berlin",
    location: "Logistikzone Ost",
    severity: "medium",
    status: "open",
    reportedAt: toIsoMinutesAgo(260),
    description:
      "Anlieferung mit falscher Laenge festgestellt. Ruecksprache mit Lieferant laeuft.",
    synced: true,
  },
];

const INITIAL_COMMUNICATION_EVENTS: CommunicationEvent[] = [
  {
    id: "comm-001",
    type: "alert",
    title: "Sicherheitswarnung Baustelle A",
    message:
      "Bereich um Bauabschnitt A bleibt bis 11:30 Uhr gesperrt. Kontrollgang wird koordiniert.",
    timestamp: toIsoMinutesAgo(45),
    channel: "Teams",
    actor: "Sicherheitsbeauftragter",
    relatedProject: "Wohnhaus Muenchen",
  },
  {
    id: "comm-002",
    type: "delivery",
    title: "Lieferung Betonstahl unterwegs",
    message: "Spedition meldet Ankunft in 40 Minuten. Entladeteam einplanen.",
    timestamp: toIsoMinutesAgo(70),
    channel: "SMS",
    actor: "Logistikzentrale",
    relatedProject: "Buerogebaeude Berlin",
  },
  {
    id: "comm-003",
    type: "update",
    title: "Voice-Notiz vom Vorarbeiter",
    message:
      "Betonteil #23 erfolgreich verbaut, Sichtbeton bestaetigt. Naechster Abschnitt startet 14:00 Uhr.",
    timestamp: toIsoMinutesAgo(110),
    channel: "App",
    actor: "Vorarbeiter Team Nord",
    relatedProject: "Wohnhaus Muenchen",
  },
  {
    id: "comm-004",
    type: "safety",
    title: "PPE-Check abgeschlossen",
    message:
      "Team West vollstaendig mit PSA ausgestattet. Naechste Pruefung 17:00 Uhr.",
    timestamp: toIsoMinutesAgo(180),
    channel: "Email",
    actor: "Sicherheitsassistenz",
    relatedProject: "Buerogebaeude Berlin",
  },
];

export const JOURNAL_WEATHER_OPTIONS = [
  "Bewoelkt 18 deg C",
  "Leichter Regen 16 deg C",
  "Sonne 22 deg C",
  "Windig 14 deg C",
];

export const JOURNAL_SHIFT_OPTIONS = [
  { value: "Fruehschicht", label: "Fruehschicht" },
  { value: "Spaetschicht", label: "Spaetschicht" },
  { value: "Nachtschicht", label: "Nachtschicht" },
];

export function useFieldWorkerPageState() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [currentLocation, setCurrentLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [activeTab, setActiveTab] = useState("today");
  const [searchTerm, setSearchTerm] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(
    INITIAL_JOURNAL_ENTRIES,
  );
  const [issueReports, setIssueReports] = useState<IssueReport[]>(
    INITIAL_ISSUE_REPORTS,
  );
  const [communicationEvents, setCommunicationEvents] = useState<
    CommunicationEvent[]
  >(INITIAL_COMMUNICATION_EVENTS);
  const [pendingJournalEntries, setPendingJournalEntries] = useState<
    JournalEntry[]
  >([]);
  const [pendingIssueReports, setPendingIssueReports] = useState<IssueReport[]>(
    [],
  );
  const [isJournalDialogOpen, setIsJournalDialogOpen] = useState(false);
  const [isIssueDialogOpen, setIsIssueDialogOpen] = useState(false);
  const [journalAttachmentCount, setJournalAttachmentCount] = useState(0);
  const [newJournalEntry, setNewJournalEntry] = useState<JournalDraft>(() =>
    createInitialJournalDraft(
      JOURNAL_WEATHER_OPTIONS[0],
      JOURNAL_SHIFT_OPTIONS[0].value,
    ),
  );
  const [newIssueReport, setNewIssueReport] = useState<IssueDraft>(
    createInitialIssueDraft,
  );

  useEffect(() => {
    const handleOnlineStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", handleOnlineStatus);
    window.addEventListener("offline", handleOnlineStatus);
    return () => {
      window.removeEventListener("online", handleOnlineStatus);
      window.removeEventListener("offline", handleOnlineStatus);
    };
  }, []);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCurrentLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (error) => console.error("Geolocation error:", error),
      { enableHighAccuracy: true },
    );
  }, []);

  useEffect(() => {
    if (!isOnline) return;

    if (pendingJournalEntries.length > 0) {
      setJournalEntries((prev) =>
        prev.map((entry) =>
          pendingJournalEntries.some((pending) => pending.id === entry.id)
            ? { ...entry, synced: true }
            : entry,
        ),
      );
      setPendingJournalEntries([]);
    }

    if (pendingIssueReports.length > 0) {
      setIssueReports((prev) =>
        prev.map((issue) =>
          pendingIssueReports.some((pending) => pending.id === issue.id)
            ? { ...issue, synced: true }
            : issue,
        ),
      );
      setPendingIssueReports([]);
    }
  }, [isOnline, pendingJournalEntries, pendingIssueReports]);

  const todayTasks = useMemo<TodayTask[]>(
    () => [
      {
        id: "TASK-001",
        title: "Betonpruefung Fundament",
        project: "Wohnhaus Muenchen",
        priority: "high",
        status: "pending",
        deadline: "10:00",
        location: "Musterstrasse 12, Muenchen",
        description: "Qualitaetskontrolle des gegossenen Fundaments.",
        equipment: ["Pruefgeraet", "Kamera"],
        estimatedTime: "30 min",
      },
      {
        id: "TASK-002",
        title: "Materiallieferung pruefen",
        project: "Buerogebaeude Berlin",
        priority: "medium",
        status: "in-progress",
        deadline: "14:00",
        location: "Alexanderplatz 5, Berlin",
        description: "Eingehende Stahltraeger kontrollieren und dokumentieren.",
        equipment: ["Tablet", "Messgeraet"],
        estimatedTime: "45 min",
      },
      {
        id: "TASK-003",
        title: "Sicherheitsrundgang",
        project: "Dachsanierung Hamburg",
        priority: "high",
        status: "pending",
        deadline: "16:30",
        location: "Hafenstrasse 88, Hamburg",
        description: "Woechentlicher Sicherheitscheck aller Arbeitsbereiche.",
        equipment: ["Checkliste", "Kamera"],
        estimatedTime: "60 min",
      },
    ],
    [],
  );

  const quickActions = useMemo<QuickAction[]>(
    () => [
      { id: "photo", iconName: "Camera", label: "Foto aufnehmen", color: "bg-blue-500" },
      { id: "report", iconName: "FileText", label: "Bericht erstellen", color: "bg-green-500" },
      { id: "emergency", iconName: "AlertTriangle", label: "Notfall melden", color: "bg-red-500" },
      { id: "checkin", iconName: "MapPin", label: "Einchecken", color: "bg-purple-500" },
    ],
    [],
  );

  const weatherInfo = useMemo(
    () => ({
      temperature: "18 deg C",
      condition: "Bewoelkt",
      humidity: "65%",
      wind: "12 km/h",
    }),
    [],
  );

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();

  const filteredTodayTasks = useMemo(() => {
    if (!normalizedSearchTerm) return todayTasks;
    return todayTasks.filter((task) =>
      [task.title, task.project, task.location].some((field) =>
        field.toLowerCase().includes(normalizedSearchTerm),
      ),
    );
  }, [normalizedSearchTerm, todayTasks]);

  const filteredJournalEntries = useMemo(() => {
    const sorted = [...journalEntries].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
    if (!normalizedSearchTerm) return sorted;
    return sorted.filter((entry) =>
      [entry.summary, entry.author, entry.weather].some((field) =>
        field.toLowerCase().includes(normalizedSearchTerm),
      ),
    );
  }, [journalEntries, normalizedSearchTerm]);

  const filteredIssueReports = useMemo(() => {
    if (!normalizedSearchTerm) return issueReports;
    return issueReports.filter((issue) =>
      [issue.title, issue.project, issue.location, issue.description].some(
        (field) => field.toLowerCase().includes(normalizedSearchTerm),
      ),
    );
  }, [issueReports, normalizedSearchTerm]);

  const filteredCommunicationEvents = useMemo(() => {
    if (!normalizedSearchTerm) return communicationEvents;
    return communicationEvents.filter((event) =>
      [
        event.title,
        event.message,
        event.channel,
        event.actor,
        event.relatedProject || "",
      ].some((field) => field.toLowerCase().includes(normalizedSearchTerm)),
    );
  }, [communicationEvents, normalizedSearchTerm]);

  const journalEntriesToday = useMemo(() => {
    const today = new Date();
    return journalEntries.filter((entry) => {
      const date = new Date(entry.date);
      return (
        date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate()
      );
    }).length;
  }, [journalEntries]);

  const openIssuesCount = useMemo(
    () => issueReports.filter((issue) => issue.status !== "resolved").length,
    [issueReports],
  );
  const pendingDeliveriesCount = useMemo(
    () =>
      communicationEvents.filter((event) => event.type === "delivery").length,
    [communicationEvents],
  );
  const unsyncedItemsCount = useMemo(
    () =>
      journalEntries.filter((entry) => !entry.synced).length +
      issueReports.filter((issue) => !issue.synced).length,
    [journalEntries, issueReports],
  );
  const offlineQueueCount =
    pendingJournalEntries.length + pendingIssueReports.length;

  const handlePhotoCapture = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      setPhotoPreview(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      setPhotoPreview(loadEvent.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleJournalAttachmentChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    setJournalAttachmentCount(files?.length ?? 0);
    const file = files?.[0];
    if (!file) {
      setPhotoPreview(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = (loadEvent) => {
      setPhotoPreview(loadEvent.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveJournalEntry = () => {
    if (!newJournalEntry.summary.trim()) return;
    const entry: JournalEntry = buildJournalEntry({
      attachmentCount: journalAttachmentCount,
      author: "Teamleitung",
      draft: newJournalEntry,
      isOnline,
    });
    setJournalEntries((prev) => [entry, ...prev]);
    if (!isOnline) {
      setPendingJournalEntries((prev) => [...prev, entry]);
    }
    setCommunicationEvents((prev) => [
      {
        id: `comm-${Date.now()}`,
        type: "update",
        title: "Journal aktualisiert",
        message:
          entry.summary.length > 120
            ? `${entry.summary.slice(0, 120)}...`
            : entry.summary,
        timestamp: new Date().toISOString(),
        channel: "App",
        actor: entry.author,
        relatedProject: todayTasks[0]?.project ?? "Baustelle",
      },
      ...prev,
    ]);
    setNewJournalEntry((prev) => resetJournalDraft(prev));
    setJournalAttachmentCount(0);
    setPhotoPreview(null);
    setIsJournalDialogOpen(false);
  };

  const handleSaveIssueReport = () => {
    if (!newIssueReport.title.trim()) return;
    const issue: IssueReport = buildIssueReport({
      currentLocation,
      draft: newIssueReport,
      isOnline,
    });
    setIssueReports((prev) => [issue, ...prev]);
    if (!isOnline) {
      setPendingIssueReports((prev) => [...prev, issue]);
    }
    setCommunicationEvents((prev) => [
      {
        id: `comm-${Date.now() + 1}`,
        type: issue.severity === "low" ? "update" : "alert",
        title: `Vorfall: ${issue.title}`,
        message: issue.description || "Neue Meldung ohne Beschreibung.",
        timestamp: new Date().toISOString(),
        channel: "App",
        actor: "Baustellen-Team",
        relatedProject: issue.project,
      },
      ...prev,
    ]);
    setNewIssueReport(createInitialIssueDraft());
    setIsIssueDialogOpen(false);
  };

  return {
    isOnline,
    currentLocation,
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    photoPreview,
    todayTasks,
    quickActions,
    weatherInfo,
    filteredTodayTasks,
    filteredJournalEntries,
    filteredIssueReports,
    filteredCommunicationEvents,
    journalEntriesToday,
    openIssuesCount,
    pendingDeliveriesCount,
    pendingJournalCount: pendingJournalEntries.length,
    pendingIssueCount: pendingIssueReports.length,
    unsyncedItemsCount,
    offlineQueueCount,
    isJournalDialogOpen,
    setIsJournalDialogOpen,
    isIssueDialogOpen,
    setIsIssueDialogOpen,
    journalAttachmentCount,
    newJournalEntry,
    setNewJournalEntry,
    newIssueReport,
    setNewIssueReport,
    handlePhotoCapture,
    handleJournalAttachmentChange,
    handleSaveJournalEntry,
    handleSaveIssueReport,
  };
}
