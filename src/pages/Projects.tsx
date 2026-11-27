import React, { useState, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link, useNavigate } from "react-router-dom";
import AppointmentDialog, {
  AppointmentFormData,
} from "@/components/AppointmentDialog";
import { StoredAppointment } from "@/services/appointmentService";
import { useProjects, useProjectStats, useInvalidateProjectCapacity, useInvalidateProjectHours } from "@/hooks/api/useProjects";
import { useAppointments, useCreateAppointment } from "@/hooks/useAppointments";
import { toast } from "@/hooks/use-toast";
import {
  Building,
  Plus,
  Edit,
  Trash2,
  Users,
  MapPin,
  Calendar,
  Euro,
  Search,
  Filter,
  Calculator,
  Clock,
  CheckCircle,
  BarChart3,
  Target,
  AlertTriangle,
  AlertCircle,
  TrendingUp,
  Activity,
  Star,
  UserPlus,
  Mail,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { LayoutWithSidebar } from "@/components/LayoutWithSidebar";
import { InvoiceGenerationDialog } from "@/components/dialogs/InvoiceGenerationDialog";
import CentralProjectCostView from "@/components/project/CentralProjectCostView";
import CentralProjectSectionLaborView from "@/components/project/CentralProjectSectionLaborView";
import CentralProjectRevenueView from "@/components/project/CentralProjectRevenueView";
import CentralProjectAdjustmentView from "@/components/project/CentralProjectAdjustmentView";
import CentralProjectSollIstView from "@/components/project/CentralProjectSollIstView";
import CentralProjectLaborView from "@/components/project/CentralProjectLaborView";
import CentralProjectTeam from "@/components/project/CentralProjectTeam";
import CentralProjectTasks from "@/components/project/CentralProjectTasks";
import CentralProjectDrawings from "@/components/project/CentralProjectDrawings";
import CentralProjectHours from "@/components/project/CentralProjectHours";
import { useAuth } from "@/contexts/AuthContext";
import { ProjectCreationForm } from "@/components/project/ProjectCreationForm";
import { ProjectDetailOverview, ProjectOverviewCard, ProjectStatusBadge } from "@/components/project/ProjectOverviewCard";
import {
  normalizeProjectOverview,
  ProjectOverview,
  ProjectTeamMember,
} from "@/components/project/projectOverview";
import { useProjectsPageState } from "@/components/project/useProjectsPageState";
import { ProjectArchivePanel } from '@/components/project/ProjectArchivePanel';
import { MultiWindowDialog } from "@/components/ui/dialog";
import { DialogFrame } from "@/components/ui/dialog-frame";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { getEnvVar } from "@/utils/env";
import PersonalAgenda from "@/components/dashboard/PersonalAgenda";

import DocumentDownloadList, {
  DocumentDownloadItem,
} from "@/components/project/DocumentDownloadList";
import ExcelSyncPanel from "@/components/project/ExcelSyncPanel";
import { AdvancedDocumentManager } from "@/components/dialogs/AdvancedDocumentManager";
import { ProjectProgressDashboard } from "@/components/project/ProjectProgressDashboard";
import {
  PageHeaderCard,
  PageKpiGrid,
} from "@/components/ui/page-patterns";

const currencyFormatter = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});
const formatCurrency = (value: number) => currencyFormatter.format(value);
const emptyLegacyAppointments: StoredAppointment[] = [];

function ProjectProgress({ central, value, className }: { central: boolean; value: number; className?: string }) {
  if (central) return <p className="text-sm text-muted-foreground">Fortschritt nicht erfasst</p>;
  return <div className={className}><span>{value}%</span><Progress value={value} /></div>;
}

export function CentralProjectSummary({ projectId }: { projectId: string }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const query = useProjectStats(projectId);
  if (!isAuthenticated || isLoading || user?.status !== 'ACTIVE' || !['ADMIN', 'MANAGER', 'USER'].includes(user.role)) return <p role="alert">Aktive Firmenanmeldung für die Projektstatistik erforderlich.</p>;
  if (query.isLoading) return <p role="status">Projektstatistik wird geladen …</p>;
  const data = query.data;
  if (query.error || !data || data.organizationId !== user?.organizationId || data.projectId !== projectId || data.scope !== (user?.role === 'USER' ? 'SELF' : 'PROJECT')) {
    return <div role="alert"><p>Projektstatistik nicht verfügbar. Es werden keine Ersatzwerte angezeigt.</p><Button variant="outline" onClick={() => void query.refetch()}>Statistik erneut laden</Button></div>;
  }
  return <Card>
    <CardHeader><CardTitle>Zentrale Projektnachweise</CardTitle><CardDescription>{data.scope === 'SELF' ? 'Ihre eigenen Arbeitszeiten und selbst erstellten oder Ihnen zugewiesenen Termine.' : 'Alle gespeicherten Termine und Arbeitszeiteinträge dieses Projekts.'}</CardDescription></CardHeader>
    <CardContent className="dialog-container space-y-4">
      <dl className="grid grid-cols-1 gap-4 dialog-sm:grid-cols-2">
        <div><dt className="font-medium">Termine</dt><dd>{data.appointments.scheduled} geplant · {data.appointments.completed} erledigt · {data.appointments.cancelled} abgesagt</dd></div>
        <div><dt className="font-medium">Arbeitszeiteinträge</dt><dd>{data.laborEntries.pending} offen · {data.laborEntries.approved} freigegeben · {data.laborEntries.cancelled} storniert</dd></div>
        <div><dt className="font-medium">{data.scope === 'SELF' ? 'Meine aktive Teamzuordnung' : 'Aktive Teamzuordnungen'}</dt><dd>{data.teamMembers}</dd></div>
        <div><dt className="font-medium">{data.scope === 'SELF' ? 'Meine Aufgaben' : 'Projektaufgaben'}</dt><dd>{data.completedTasks} von {data.totalTasks} erledigt · {data.overdueTasks} über geplantem Endtermin · {data.cancelledTasks} storniert</dd><dd>{data.taskCompletionPercent === null ? 'Noch keine aktive Aufgabenbasis' : `${data.taskCompletionPercent} % Aufgabenerledigung nach Anzahl`}</dd></div>
      </dl>
      <p className="text-sm text-muted-foreground">Baufortschritt ist nicht gemessen. Aufgabenerledigung zählt erledigte, nicht stornierte Aufgaben gleichgewichtet – keine Bauleistung oder Stundenbewertung. Planung und Puffer im Reiter Aufgaben, Teamzuordnungen im Reiter Team. Kosten und Stundenbeträge finden Sie in der berechtigten Nachkalkulation.</p>
    </CardContent>
  </Card>;
}

const Projects = () => {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const centralMode = getEnvVar('VITE_USE_API', 'false') === 'true';
  const mayReadProjectCosts = Boolean(user?.organizationId && ['ADMIN', 'MANAGER'].includes(user.role));
  const mayArchiveProjects = Boolean(isAuthenticated && !authLoading && user?.id && user.organizationId && user.status === 'ACTIVE' && ['ADMIN', 'MANAGER'].includes(user.role));
  const navigate = useNavigate();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAppointmentDialog, setShowAppointmentDialog] = useState(false);
  const [selectedProject, setSelectedProject] = useState<string | undefined>(
    undefined,
  );
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);
  const [activeProject, setActiveProject] = useState<ProjectOverview | null>(
    null,
  );
  const [projectDetailTab, setProjectDetailTab] = useState('overview');
  const activeProjectRef = React.useRef(activeProject);
  activeProjectRef.current = activeProject;
  const openProjectOverview = useCallback((project: ProjectOverview | null, tab = 'overview') => {
    // There is one project window. Never replace a mounted task/time form from the background list.
    if (project && activeProjectRef.current) {
      toast({ title: 'Projektfenster bereits geöffnet', description: 'Bitte das geöffnete Projektfenster zuerst schließen. Eingaben und der gewählte Bereich bleiben erhalten.' });
      return;
    }
    setProjectDetailTab(tab);
    setActiveProject(project);
  }, []);
  const [isProjectDialogFullscreen, setIsProjectDialogFullscreen] =
    useState(false);
  const [selectedProjectForInvoice, setSelectedProjectForInvoice] = useState<{
    id: string;
    name: string;
    customer: string;
    customerId: string;
    customerEmail?: string;
    customerAddress?: string;
  } | null>(null);
  const [showNachkalkulationDialog, setShowNachkalkulationDialog] =
    useState(false);
  const [
    selectedProjectForNachkalkulation,
    setSelectedProjectForNachkalkulation,
  ] = useState<ProjectOverview | null>(null);

  const [excelSyncing, setExcelSyncing] = useState(false);
  const [lastExcelSyncMessage, setLastExcelSyncMessage] = useState<
    string | null
  >(null);

  // Team management state
  const [showAddMemberDialog, setShowAddMemberDialog] = useState(false);
  const [newMember, setNewMember] = useState<Partial<ProjectTeamMember>>({
    name: "",
    role: "",
    email: "",
    phone: "",
    hourlyRate: 0,
    isExternal: false,
  });

  // API hooks for appointments
  const {
    data: localAppointments = emptyLegacyAppointments,
    isLoading: appointmentsLoading,
    error: appointmentsError,
  } = useAppointments(undefined, !centralMode);
  const appointments = centralMode ? emptyLegacyAppointments : localAppointments;
  const createAppointmentMutation = useCreateAppointment();
  const {
    data: projectsData = [],
    isLoading,
    isFetching: projectsFetching,
    error: projectsError,
    refetch: refetchProjects,
  } = useProjects({ archive: 'include' });
  const projects = useMemo(
    () => projectsData.map((project) => normalizeProjectOverview(project)),
    [projectsData],
  );
  const invalidateCapacity = useInvalidateProjectCapacity();
  const invalidateHours = useInvalidateProjectHours();
  const {
    activeTab,
    setActiveTab,
    searchTerm,
    setSearchTerm,
    statusFilter,
    setStatusFilter,
    isCreatingProject,
    newProjectForm,
    resetProjectForm,
    updateProjectFormField,
    handleCreateProject,
    favoriteProjectIdSet,
    visibleFavoriteProjects,
    hiddenFavoriteCount,
    filteredProjects,
    toggleFavoriteProject,
    handleProjectArchive,
    isArchivingProject,
  } = useProjectsPageState({
    projects,
    projectsPending: isLoading || projectsFetching,
    loadLinkedProject: centralMode,
    refetchProjects,
    onOpenProject: openProjectOverview,
    onProjectLifecycleSaved: invalidateCapacity,
  });
  const [creationOpened, setCreationOpened] = useState(false);
  const initialCreationForm = React.useRef(newProjectForm);
  React.useEffect(() => { if (activeTab === 'create') setCreationOpened(true); }, [activeTab]);

  const handleAddTeamMember = () => {
    if (!activeProject || !newMember.name || !newMember.role) {
      toast({
        title: "Fehlende Daten",
        description: "Name und Rolle sind erforderlich.",
        variant: "destructive",
      });
      return;
    }

    const member: ProjectTeamMember = {
      id: `TM-${Date.now()}`,
      name: newMember.name,
      role: newMember.role,
      email: newMember.email || "",
      phone: newMember.phone || "",
      hourlyRate: newMember.hourlyRate || 0,
      isExternal: newMember.isExternal || false,
      joinedAt: new Date().toISOString().split("T")[0],
    };

    // Update project with new team member
    const updatedProject = {
      ...activeProject,
      teamMembers: [...(activeProject.teamMembers || []), member],
      team: (activeProject.teamMembers?.length || 0) + 1,
    };

    setActiveProject(updatedProject);
    setNewMember({
      name: "",
      role: "",
      email: "",
      phone: "",
      hourlyRate: 0,
      isExternal: false,
    });
    setShowAddMemberDialog(false);

    toast({
      title: "Mitarbeiter hinzugefuegt",
      description: `${member.name} wurde zum Team hinzugefuegt.`,
    });
  };

  const handleRemoveTeamMember = (memberId: string) => {
    if (!activeProject) return;

    const updatedProject = {
      ...activeProject,
      teamMembers:
        activeProject.teamMembers?.filter((m) => m.id !== memberId) || [],
      team: Math.max(0, (activeProject.teamMembers?.length || 1) - 1),
    };

    setActiveProject(updatedProject);

    toast({
      title: "Mitarbeiter entfernt",
      description: "Der Mitarbeiter wurde aus dem Team entfernt.",
    });
  };

  const totalBudget = projects.reduce((sum, p) => sum + p.budget, 0);
  const activeProjects = projects.filter((p) => p.status === "active").length;
  const avgProgress =
    projects.length > 0
      ? Math.round(
          projects.reduce((sum, p) => sum + p.progress, 0) / projects.length,
        )
      : 0;

  const projectById = useMemo(
    () => new Map(projects.map((project) => [project.id, project])),
    [projects],
  );
  const centralTaskEntry = <div className="space-y-3 py-4">
    <p className="text-sm text-muted-foreground">Zentrale Aufgaben mit Vorgängern, Terminkonflikten und getrenntem Puffer im Projektdetail öffnen. Noch keine automatische Terminverschiebung oder projektübergreifende Kapazitätsplanung.</p>
    <label className="block space-y-1 text-sm">Projekt wählen<select aria-label="Projekt für zentrale Aufgaben" className="h-10 w-full rounded-md border bg-background px-2" value="" onChange={event => { const project = projectById.get(event.target.value); if (project) openProjectOverview(project, 'tasks'); }}><option value="">Projekt wählen</option>{projects.map(project => <option key={project.id} value={project.id}>{project.name}{project.status === 'archived' ? ' · Archiv' : ''}</option>)}</select></label>
  </div>;

  const projectAppointmentCounts = useMemo(() => {
    const counts = new Map<string, number>();
    appointments.forEach((appointment) => {
      if (!appointment.projectId || appointment.projectId === "no-project") {
        return;
      }
      counts.set(
        appointment.projectId,
        (counts.get(appointment.projectId) ?? 0) + 1,
      );
    });
    return counts;
  }, [appointments]);

  const upcomingAppointments = useMemo<StoredAppointment[]>(() => {
    const now = Date.now();
    return [...appointments]
      .filter((appointment) => {
        const timestamp = new Date(
          `${appointment.date}T${appointment.startTime || "00:00"}`,
        ).getTime();
        return !Number.isNaN(timestamp) && timestamp >= now;
      })
      .sort(
        (a, b) =>
          new Date(`${a.date}T${a.startTime || "00:00"}`).getTime() -
          new Date(`${b.date}T${b.startTime || "00:00"}`).getTime(),
      )
      .slice(0, 8);
  }, [appointments]);

  const handleCreateProjectAppointment = useCallback(
    (projectId?: string) => {
      if (centralMode) {
        navigate('/calendar', { state: { projectId: projectId && projectId !== 'no-project' ? projectId : undefined } });
        return;
      }
      setSelectedProject(
        projectId && projectId !== "no-project" ? projectId : undefined,
      );
      setShowAppointmentDialog(true);
      setActiveTab("termine");
    },
    [centralMode, navigate, setSelectedProject, setShowAppointmentDialog, setActiveTab],
  );

  const handleOpenInvoiceDialog = useCallback(
    (project: ProjectOverview) => {
      setSelectedProjectForInvoice({
        id: project.id,
        name: project.name,
        customer: project.customer,
        customerId: project.customerId,
        customerEmail: project.customerEmail,
        customerAddress: project.customerAddress ?? project.address,
      });
      setShowInvoiceDialog(true);
    },
    [setSelectedProjectForInvoice, setShowInvoiceDialog],
  );

  const handleInvoiceDialogChange = useCallback(
    (open: boolean) => {
      setShowInvoiceDialog(open);
      if (!open) {
        setSelectedProjectForInvoice(null);
      }
    },
    [setShowInvoiceDialog, setSelectedProjectForInvoice],
  );

  const handleOpenNachkalkulation = useCallback(
    (project: ProjectOverview) => {
      setSelectedProjectForNachkalkulation(project);
      setShowNachkalkulationDialog(true);
    },
    [setSelectedProjectForNachkalkulation, setShowNachkalkulationDialog],
  );

  const handleNachkalkulationDialogChange = useCallback(
    (open: boolean) => {
      setShowNachkalkulationDialog(open);
      if (!open) {
        setSelectedProjectForNachkalkulation(null);
      }
    },
    [setShowNachkalkulationDialog],
  );

  const handleDocumentDownload = useCallback(
    (documentName: string, projectName: string) => {
      toast({
        title: "Download gestartet",
        description: `${documentName} (${projectName}) wird vorbereitet.`,
      });
    },
    [],
  );

  const documentDownloads = useMemo<DocumentDownloadItem[]>(() => {
    const accentByStatus: Record<string, string> = {
      active: "text-blue-500",
      planning: "text-amber-500",
      completed: "text-green-500",
      paused: "text-slate-500",
    };
    return projects.flatMap((project) =>
      project.documents.map((docName, index) => ({
        id: `${project.id}-${index}`,
        title: docName,
        description: `${project.name} - ${project.customer}`,
        accentColorClass:
          accentByStatus[project.status] ?? "text-muted-foreground",
        onDownload: () => handleDocumentDownload(docName, project.name),
      })),
    );
  }, [projects, handleDocumentDownload]);

  const handleExcelUpload = useCallback((files: File[]) => {
    if (!files.length) return;
    setExcelSyncing(true);
    const fileCountText = `${files.length} Datei${
      files.length > 1 ? "en" : ""
    }`;
    setLastExcelSyncMessage(`Synchronisation gestartet (${fileCountText})`);
    setTimeout(() => {
      setExcelSyncing(false);
      setLastExcelSyncMessage(
        `Zuletzt synchronisiert am ${new Date().toLocaleString("de-DE")}`,
      );
      toast({
        title: "Excel synchronisiert",
        description: `${fileCountText} verarbeitet.`,
      });
    }, 1200);
  }, []);

  // Handle appointment creation
  const handleSaveAppointment = async (
    appointmentData: AppointmentFormData,
  ) => {
    try {
      const savedAppointment =
        await createAppointmentMutation.mutateAsync(appointmentData);
      const relatedProject = savedAppointment.projectId
        ? projectById.get(savedAppointment.projectId)
        : undefined;
      const startDateTime = new Date(
        `${savedAppointment.date}T${savedAppointment.startTime || "00:00"}`,
      );
      const formattedDate = Number.isNaN(startDateTime.getTime())
        ? savedAppointment.date
        : startDateTime.toLocaleString("de-DE");

      toast({
        title: "Termin erstellt",
        description: `${savedAppointment.title}${
          relatedProject ? ` - ${relatedProject.name}` : ""
        } am ${formattedDate}.`,
      });

      setShowAppointmentDialog(false);
      setSelectedProject(undefined);
      setActiveTab("termine");
    } catch (error) {
      console.error("Error creating appointment:", error);
      toast({
        variant: "destructive",
        title: "Fehler",
        description: "Der Termin konnte nicht erstellt werden.",
      });
    }
  };

  const pageWrapperClass = isFullscreen
    ? "fixed inset-0 z-50 bg-background overflow-auto p-6"
    : "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8";

  const contentWrapperClass = isFullscreen
    ? "space-y-6 max-h-[calc(100vh-220px)] overflow-auto pr-1"
    : "space-y-6";

  if (isLoading || projectsError) return <LayoutWithSidebar breadcrumbItems={[{ label: 'Projekte' }]}><div className="p-6">
    {projectsError ? <div role="alert" className="space-y-3"><p>Die zentralen Projekte konnten nicht geladen werden. Es werden keine Ersatzprojekte oder Nullwerte als Erfolg angezeigt.</p><Button onClick={() => void refetchProjects()}>Projekte erneut laden</Button></div> : <p role="status">Zentrale Projekte werden geladen…</p>}
  </div></LayoutWithSidebar>;

  return (
    <LayoutWithSidebar
      breadcrumbItems={[
        { label: "Home", href: "/dashboard" },
        { label: "Projekte" },
      ]}
    >
      <div
        className={`flex-1 space-y-6 bg-gray-50/50 p-4 pt-6 dark:bg-gray-900/50 md:p-6 lg:p-8 ${
          isFullscreen
            ? "fixed inset-0 z-[100] overflow-auto"
            : "mx-auto min-h-screen w-full max-w-[1600px]"
        }`}
      >
        <PageHeaderCard
          className="mb-8"
          eyebrow="Projektsteuerung"
          title="Projekte"
          description="Verwalten Sie Bauprojekte, Termine, Dokumente und Teamstatus in einer zentralen Arbeitsflaeche."
          actions={
            <>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsFullscreen((prev) => !prev)}
                aria-label={
                  isFullscreen ? "Ansicht verkleinern" : "Ansicht vergroessern"
                }
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </Button>
              <Button
                variant={activeTab === 'create' ? 'outline' : 'default'}
                onClick={() => setActiveTab(activeTab === 'create' ? 'overview' : 'create')}
              >
                {activeTab !== 'create' && <Plus className="h-4 w-4" />}
                {activeTab === 'create' ? 'Zur Übersicht' : 'Neues Projekt'}
              </Button>
              <Button
                variant="outline"
                onClick={() => handleCreateProjectAppointment()}
              >
                <Calendar className="h-4 w-4 mr-2" />
                Termin hinzufuegen
              </Button>
            </>
          }
        />

        <div className={contentWrapperClass}>
          {/* Stats Cards */}
          <PageKpiGrid className={activeTab === 'overview' ? 'mb-8' : 'hidden'} hidden={activeTab !== 'overview'} aria-label="Projektübersicht in Zahlen">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Gesamt Projekte
                </CardTitle>
                <Building className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{projects.length}</div>
                <p className="text-xs text-muted-foreground">
                  {activeProjects} aktiv · {projects.filter(project => project.status === 'archived').length} archiviert
                </p>
              </CardContent>
            </Card>

            {mayReadProjectCosts && <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Gesamtbudget
                </CardTitle>
                <Euro className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {formatCurrency(totalBudget)}
                </div>
                <p className="text-xs text-muted-foreground">
                  Einkaufs-Istkosten siehe Nachkalkulation
                </p>
              </CardContent>
            </Card>}

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Durchschn. Fortschritt
                </CardTitle>
                <Calculator className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <ProjectProgress central={centralMode} value={avgProgress} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  Team Groesse
                </CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {centralMode ? 'Siehe Projektteam' : projects.reduce((sum, p) => sum + (Number(p.team) || 0), 0)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {centralMode ? 'Aktive Zuordnungen im Projektdetail – keine Mehrfachzählung als Mitarbeitergesamtzahl' : 'Mitarbeiter gesamt'}
                </p>
              </CardContent>
            </Card>
          </PageKpiGrid>

          {/* Main Content */}
          <Tabs
            hidden={activeTab === 'create'}
            value={activeTab === 'create' ? 'overview' : activeTab}
            onValueChange={setActiveTab}
            className="space-y-6"
          >
            <TabsList aria-label="Projektansichten" className="grid h-auto w-full grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-1 rounded-lg bg-muted/50 p-1 [&>button]:whitespace-normal [&>button]:px-2">
              <TabsTrigger
                value="overview"
                className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                Uebersicht
              </TabsTrigger>
              <TabsTrigger
                value="timeline"
                className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                Timeline
              </TabsTrigger>
              <TabsTrigger
                value="termine"
                className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                Termine
              </TabsTrigger>
              <TabsTrigger
                value="gantt"
                className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                Gantt / Timeline
              </TabsTrigger>
              <TabsTrigger
                value="tasks"
                className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                Aufgaben
              </TabsTrigger>
              <TabsTrigger
                value="analytics"
                className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                Analytics
              </TabsTrigger>
              <TabsTrigger
                value="excel"
                className="rounded-md px-4 py-3 text-sm font-medium transition-all data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                Excel Integration
              </TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
              {/* Favorites Section */}
              {visibleFavoriteProjects.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Ihre Favoriten</CardTitle>
                    <CardDescription>
                      Markierte Projekte erscheinen hier an erster Stelle und
                      lassen sich jederzeit anpassen.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {visibleFavoriteProjects.map((project) => {
                        const isFavorite = favoriteProjectIdSet.has(project.id);
                        return (
                          <div
                            key={project.id}
                            className="min-w-0 border rounded-lg p-4 bg-muted/40 dark:bg-muted/10 hover:border-primary transition [overflow-wrap:anywhere]"
                          >
                            <div className="flex min-w-0 items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                  <h3 className="font-semibold text-base">
                                    {project.name}
                                  </h3>
                                  <ProjectStatusBadge status={project.status} />
                                </div>
                                <p className="text-sm text-muted-foreground mt-1">
                                  {project.customer} - {project.location}
                                </p>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className={
                                  isFavorite
                                    ? "h-11 w-11 shrink-0 text-amber-600"
                                    : "h-11 w-11 shrink-0 text-muted-foreground"
                                }
                                aria-pressed={isFavorite}
                                onClick={() =>
                                  toggleFavoriteProject(project.id)
                                }
                                aria-label={
                                  isFavorite
                                    ? "Favorit entfernen"
                                    : "Als Favorit markieren"
                                }
                              >
                                <Star
                                  className="h-5 w-5"
                                  fill={isFavorite ? "currentColor" : "none"}
                                />
                              </Button>
                            </div>
                            <div className="mt-4 space-y-2 text-sm">
                              <ProjectProgress central={centralMode} value={project.progress} />
                              {mayReadProjectCosts && <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Budget</span>
                                <span>
                                  EUR {project.budget.toLocaleString("de-DE")}
                                </span>
                              </div>}
                            </div>
                            <Button
                              variant="outline"
                              className="mt-4 min-h-11 w-full whitespace-normal"
                              onClick={() => openProjectOverview(project)}
                            >
                              Details anzeigen
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                    {hiddenFavoriteCount > 0 && (
                      <p className="text-xs text-muted-foreground mt-4">
                        +{hiddenFavoriteCount} weitere Favoriten. Nutzen Sie die
                        Suchfunktion, um sie aufzurufen.
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Search and Filter */}
              <Card className="min-w-0">
                <CardHeader className="p-3 sm:p-6">
                  <CardTitle className="text-base">Projekte verwalten</CardTitle>
                  <CardDescription>Projekt öffnen oder nach Kunde, Standort und Projekt-ID suchen.</CardDescription>
                </CardHeader>
                <CardContent className="min-w-0 space-y-4 p-3 pt-0 sm:p-6 sm:pt-0">
                  <fieldset className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border bg-muted/20 p-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <legend className="sr-only">Projekte suchen und filtern</legend>
                    <label className="min-w-0 space-y-1 text-xs font-medium">Suche
                    <div className="relative">
                      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4" />
                      <Input
                        aria-label="Projekte durchsuchen"
                        placeholder="Projekte durchsuchen..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="h-11 pl-10"
                      />
                    </div>
                    </label>
                    <label htmlFor="project-status-filter" className="min-w-0 space-y-1 text-xs font-medium">Projektstatus
                      <select aria-label="Projektstatus filtern" id="project-status-filter" value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <option value="all">Alle (ohne Archiv)</option>
                        <option value="active">Aktiv</option>
                        <option value="completed">Fertig</option>
                        <option value="planning">Planung</option>
                        <option value="quote">Angebot</option>
                        <option value="paused">Pausiert</option>
                        <option value="archived">Archiviert</option>
                        <option value="cancelled">Storniert</option>
                      </select>
                    </label>
                  </fieldset>
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <p role="status">{filteredProjects.length} von {projects.length} geladenen Projekten · {statusFilter === 'all' ? 'Archiv ausgeblendet' : 'Statusfilter aktiv'}</p>
                    {(searchTerm || statusFilter !== 'all') && <Button type="button" variant="ghost" size="sm" onClick={() => { setSearchTerm(''); setStatusFilter('all'); }}>Filter zurücksetzen</Button>}
                  </div>

                  {/* Projects List */}
                  <section aria-label="Projektliste" className="min-w-0 space-y-4">
                    {filteredProjects.map(project => <ProjectOverviewCard
                      key={project.id}
                      project={project}
                      central={centralMode}
                      favorite={favoriteProjectIdSet.has(project.id)}
                      appointmentCount={projectAppointmentCounts.get(project.id) ?? 0}
                      permissions={{ costs: mayReadProjectCosts, archive: mayArchiveProjects }}
                      archiving={isArchivingProject}
                      actions={{
                        open: () => openProjectOverview(project),
                        appointment: () => handleCreateProjectAppointment(project.id),
                        invoice: () => handleOpenInvoiceDialog(project),
                        costs: () => handleOpenNachkalkulation(project),
                        chat: () => navigate("/chat", { state: { projectId: project.id } }),
                        archive: () => void handleProjectArchive(project),
                        restore: () => void handleProjectArchive(project, true),
                        favorite: () => toggleFavoriteProject(project.id),
                      }}
                    />)}
                    {filteredProjects.length === 0 && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{projects.length === 0 ? 'Noch keine Projekte vorhanden.' : 'Keine Projekte passen zu dieser Ansicht. Suche oder Statusfilter ändern; archivierte Projekte finden Sie unter „Archiviert“.'}</p>}
                  </section>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Projekt-Dokumente</CardTitle>
                  <CardDescription>
                    Schneller Zugriff auf zuletzt verwendete Dateien aus Ihren
                    Projekten.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {documentDownloads.length > 0 ? (
                    <DocumentDownloadList
                      items={documentDownloads}
                      downloadLabel="Herunterladen"
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Momentan sind keine Dokumente hinterlegt.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="timeline" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Clock className="h-5 w-5 text-indigo-600" />
                    <span>Projekt Timeline</span>
                  </CardTitle>
                  <CardDescription>
                    Chronologische Ansicht von Meilensteinen, Terminen und
                    Projektfortschritten
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-center py-12 text-muted-foreground">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-muted-foreground/30 bg-muted/20">
                      <Clock className="h-8 w-8 text-muted-foreground/60" />
                    </div>
                    <h3 className="text-lg font-medium mb-2">
                      Timeline wird geladen...
                    </h3>
                    <p className="text-sm">
                      Die Timeline-Visualisierung wird derzeit ueberarbeitet.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="termine" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Calendar className="h-5 w-5 text-green-600" />
                    <span>Projekt-Termine</span>
                  </CardTitle>
                  <CardDescription>
                    {centralMode ? 'Persönliche zentrale Agenda mit Projektbezug. Die vollständige Terminplanung öffnen Sie über „Termine öffnen“.' : 'Alle geplanten Termine fuer Ihre Projekte'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {centralMode ? <PersonalAgenda /> : appointmentsLoading ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
                      <Activity className="h-8 w-8 animate-spin" />
                      <span>Termine werden geladen...</span>
                    </div>
                  ) : appointmentsError ? (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                      {appointmentsError instanceof Error
                        ? appointmentsError.message
                        : "Termine konnten nicht geladen werden."}
                    </div>
                  ) : upcomingAppointments.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
                      <Calendar className="h-8 w-8 text-muted-foreground/60" />
                      <span>Keine Termine geplant.</span>
                      <Button
                        variant="outline"
                        onClick={() => handleCreateProjectAppointment()}
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Termin erstellen
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {upcomingAppointments.map((appointment) => {
                        const projectInfo = appointment.projectId
                          ? projectById.get(appointment.projectId)
                          : undefined;
                        const appointmentDate = new Date(
                          `${appointment.date}T${
                            appointment.startTime || "00:00"
                          }`,
                        );
                        const formattedDate = Number.isNaN(
                          appointmentDate.getTime(),
                        )
                          ? appointment.date
                          : appointmentDate.toLocaleString("de-DE", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            });

                        return (
                          <div
                            key={appointment.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-muted p-4"
                          >
                            <div>
                              <div className="font-medium text-sm sm:text-base">
                                {appointment.title}
                              </div>
                              <div className="text-xs sm:text-sm text-muted-foreground">
                                {formattedDate}
                              </div>
                              {appointment.location && (
                                <div className="text-xs text-muted-foreground">
                                  {appointment.location}
                                </div>
                              )}
                            </div>
                            <div className="flex flex-col items-end gap-2">
                              <Badge variant="outline">
                                {projectInfo ? projectInfo.name : "Allgemein"}
                              </Badge>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  handleCreateProjectAppointment(
                                    appointment.projectId,
                                  )
                                }
                              >
                                <Edit className="mr-2 h-3 w-3" />
                                Bearbeiten
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="gantt" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <BarChart3 className="h-5 w-5 text-purple-600" />
                    <span>Gantt Chart & Zeitplanung</span>
                  </CardTitle>
                  <CardDescription>
                    {centralMode ? 'Gespeicherte Aufgabentermine mit Vorgängerprüfung und separat sichtbarer Pufferzeit' : 'Visuelle Darstellung der Projektzeitleisten und Abhaengigkeiten'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {centralMode ? centralTaskEntry : <div className="text-center py-12 text-muted-foreground">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-muted-foreground/30 bg-muted/20">
                      <BarChart3 className="h-8 w-8 text-muted-foreground/60" />
                    </div>
                    <h3 className="text-lg font-medium mb-2">
                      Gantt-Diagramm wird geladen...
                    </h3>
                    <p className="text-sm">
                      Die interaktive Gantt-Ansicht wird derzeit ueberarbeitet
                      und steht bald zur Verfuegung.
                    </p>
                  </div>}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="tasks" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Target className="h-5 w-5 text-orange-600" />
                    <span>Aufgaben & To-Do's</span>
                  </CardTitle>
                  <CardDescription>
                    {centralMode ? 'Echte Projektaufgaben, Zuständigkeiten und Änderungshistorie' : 'Alle offenen und erledigten Aufgaben in Ihren Projekten'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {centralMode ? centralTaskEntry : <div className="text-center py-12 text-muted-foreground">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-muted-foreground/30 bg-muted/20">
                      <Target className="h-8 w-8 text-muted-foreground/60" />
                    </div>
                    <h3 className="text-lg font-medium mb-2">
                      Aufgaben werden geladen...
                    </h3>
                    <p className="text-sm">
                      Die Aufgaben-Verwaltung wird derzeit ueberarbeitet.
                    </p>
                  </div>}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="analytics" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <TrendingUp className="h-5 w-5 text-blue-600" />
                    <span>Projekt-Analytics</span>
                  </CardTitle>
                  <CardDescription>
                    Detaillierte Analysen und Kennzahlen fuer Ihre Projekte
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                    {mayReadProjectCosts && <div className="space-y-4">
                      <h4 className="font-semibold">Budgetverteilung</h4>
                      <div className="space-y-3">
                        {projects.map((project) => (
                          <div
                            key={project.id}
                            className="flex items-center justify-between"
                          >
                            <span className="text-sm">{project.name}</span>
                            <span className="text-sm font-medium">
                              {formatCurrency(project.budget)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>}

                    <div className="space-y-4">
                      <h4 className="font-semibold">Fortschrittstrends</h4>
                      <div className="space-y-3">
                        {projects.map((project) => (
                          <div key={project.id} className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-sm">{project.name}</span>
                              <ProjectProgress central={centralMode} value={project.progress} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="text-center py-8 text-muted-foreground">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-muted-foreground/30 bg-muted/20">
                      <TrendingUp className="h-8 w-8 text-muted-foreground/60" />
                    </div>
                    <h3 className="text-lg font-medium mb-2">
                      Erweiterte Analytics
                    </h3>
                    <p className="text-sm">
                      Detaillierte Diagramme und Berichte werden in der
                      naechsten Version verfuegbar sein.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>


            <TabsContent value="excel" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Excel Integration</CardTitle>
                  <CardDescription>
                    Verwalten Sie Ihre Projekte mit Excel-Vorlagen
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ExcelSyncPanel
                    onUpload={handleExcelUpload}
                    isSyncing={excelSyncing}
                    statusDescription={
                      lastExcelSyncMessage ??
                      "Laden Sie aktualisierte Excel-Dateien hoch, um Kalkulationen abzugleichen."
                    }
                  />
                  {!lastExcelSyncMessage && (
                    <p className="text-sm text-muted-foreground">
                      Nach dem Hochladen werden relevante Kennzahlen automatisch
                      im Dashboard aktualisiert.
                    </p>
                  )}
                  {lastExcelSyncMessage && (
                    <p className="text-sm text-muted-foreground">
                      {lastExcelSyncMessage}
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
          {(creationOpened || activeTab === 'create') && <section aria-label="Projekt anlegen" hidden={activeTab !== 'create'}>
            <ProjectCreationForm values={newProjectForm} isSubmitting={isCreatingProject} onFieldChange={updateProjectFormField}
              onCancel={() => {
                if (JSON.stringify(newProjectForm) !== JSON.stringify(initialCreationForm.current) && !window.confirm('Projektanlage abbrechen und diese Eingaben verwerfen?')) return;
                resetProjectForm(); setActiveTab('overview');
              }} onSubmit={handleCreateProject} />
          </section>}
        </div>

        {/* Appointment Dialog */}
        {!centralMode && <AppointmentDialog
          isOpen={showAppointmentDialog}
          onClose={() => setShowAppointmentDialog(false)}
          onSave={handleSaveAppointment}
          projects={projects.map((p) => ({
            id: p.id,
            name: p.name,
            customer: p.customer,
            status: p.status,
          }))}
          selectedProject={selectedProject}
        />}

        {/* Invoice Generation Dialog */}
        <InvoiceGenerationDialog
          open={showInvoiceDialog}
          onOpenChange={handleInvoiceDialogChange}
          projectData={selectedProjectForInvoice}
        />

        {/* Nachkalkulation Dialog */}
        <DocumentDialog
          open={showNachkalkulationDialog}
          onOpenChange={handleNachkalkulationDialogChange}
          title={`Nachkalkulation · ${selectedProjectForNachkalkulation?.name ?? 'Projekt'}`}
          description="Soll-Ist-Vergleich, Rechnungen, Einkauf und Arbeitszeiten zum Bauvorhaben."
          className="max-w-5xl"
          cancelLabel="Nachkalkulation schließen"
          footer={null}
        >
            {selectedProjectForNachkalkulation && mayReadProjectCosts && user?.organizationId ? (
              <Tabs defaultValue="overview" key={`${user.organizationId}/${selectedProjectForNachkalkulation.id}`} className="min-w-0">
                <TabsList aria-label="Nachkalkulationsbereiche" className="mb-4 grid h-auto w-full grid-cols-2 dialog-sm:grid-cols-3 dialog-md:grid-cols-6 [&>button]:min-h-11 [&>button]:min-w-0 [&>button]:whitespace-normal [&>button]:[overflow-wrap:anywhere]">
                  <TabsTrigger value="overview">Soll / Ist</TabsTrigger>
                  <TabsTrigger value="sections">Bauabschnitte</TabsTrigger>
                  <TabsTrigger value="purchase">Einkauf</TabsTrigger>
                  <TabsTrigger value="revenue">Ausgangsrechnungen</TabsTrigger>
                  <TabsTrigger value="labor">Arbeitszeiten</TabsTrigger>
                  <TabsTrigger value="adjustments">Manuelle Kosten</TabsTrigger>
                </TabsList>
                <TabsContent value="overview"><CentralProjectSollIstView projectId={selectedProjectForNachkalkulation.id} organizationId={user.organizationId} /></TabsContent>
                <TabsContent value="sections"><CentralProjectSectionLaborView projectId={selectedProjectForNachkalkulation.id} organizationId={user.organizationId} /></TabsContent>
                <TabsContent value="purchase"><CentralProjectCostView projectId={selectedProjectForNachkalkulation.id} organizationId={user.organizationId} /></TabsContent>
                <TabsContent value="revenue"><CentralProjectRevenueView projectId={selectedProjectForNachkalkulation.id} organizationId={user.organizationId} /></TabsContent>
                <TabsContent value="labor"><div className="space-y-4"><CentralProjectHours projectId={selectedProjectForNachkalkulation.id} /><CentralProjectLaborView projectId={selectedProjectForNachkalkulation.id} organizationId={user.organizationId} onSaved={invalidateHours} /></div></TabsContent>
                <TabsContent value="adjustments"><CentralProjectAdjustmentView projectId={selectedProjectForNachkalkulation.id} organizationId={user.organizationId} /></TabsContent>
              </Tabs>
            ) : (
              showNachkalkulationDialog && <p className="text-sm text-muted-foreground">
                Projekt und Berechtigung für die zentrale Kostenauswertung erforderlich.
              </p>
            )}
        </DocumentDialog>

        {/* Project Details Dialog with Documents and Team */}
        <MultiWindowDialog
          open={!!activeProject}
          onOpenChange={(open) => {
            if (!open) {
              setActiveProject(null);
              setIsProjectDialogFullscreen(false);
            }
          }}
        >
          <Tabs value={projectDetailTab} onValueChange={setProjectDetailTab} className="contents">
            <DialogFrame
              title={activeProject ? `Projekt: ${activeProject.name}` : "Projektansicht"}
              width="max-w-5xl"
              storageKey={activeProject ? `project-details:${activeProject.id}` : undefined}
              autosave={false}
              bodyClassName="[&_h3]:text-base [&_h4]:text-base"
              headerActions={
                <TabsList aria-label="Projektbereiche" className="grid h-auto min-w-0 w-full grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-1 [&>button]:min-h-11 [&>button]:min-w-0 [&>button]:whitespace-normal [&>button]:break-words [&>button]:px-2">
                  <TabsTrigger value="overview">Überblick</TabsTrigger>
                  <TabsTrigger value="fortschritt">{centralMode ? 'Projektnachweise' : 'Fortschritt'}</TabsTrigger>
                  <TabsTrigger value="documents">Dokumente</TabsTrigger>
                  <TabsTrigger value="team">Team</TabsTrigger>
                  <TabsTrigger value="tasks">Aufgaben</TabsTrigger>
                  {centralMode && <TabsTrigger value="drawings">Zeichnungen</TabsTrigger>}
                </TabsList>
              }
              fullscreen={isProjectDialogFullscreen}
              onFullscreenChange={setIsProjectDialogFullscreen}
              modal={false}
              onClose={() => {
                setActiveProject(null);
                setIsProjectDialogFullscreen(false);
              }}
            >
              <div className="min-w-0 space-y-4">
                <TabsContent value="overview" className="space-y-4">
                  {activeProject && <ProjectDetailOverview project={activeProject} central={centralMode} canReadCosts={mayReadProjectCosts}
                    onEvidence={() => setProjectDetailTab('fortschritt')}
                    onCosts={() => handleOpenNachkalkulation(activeProject)}
                  />}
                </TabsContent>

                <TabsContent value="fortschritt" className="space-y-4">
                  {activeProject && (centralMode ? <CentralProjectSummary projectId={activeProject.id} /> : (
                    <ProjectProgressDashboard
                      projectId={activeProject.id}
                      projectName={activeProject.name}
                    />
                  ))}
                </TabsContent>

                <TabsContent value="documents" className="space-y-4">
                  {centralMode && mayArchiveProjects && user?.organizationId && user.id && activeProject?.quoteId &&
                    <ProjectArchivePanel key={JSON.stringify([user.organizationId, user.id, activeProject.id, activeProject.quoteId])}
                      organizationId={user.organizationId} userId={user.id} projectId={activeProject.id} quoteId={activeProject.quoteId} />}
                  {activeProject && (
                    <AdvancedDocumentManager projectId={activeProject.id} />
                  )}
                </TabsContent>

                <TabsContent value="tasks" className="space-y-4">
                  {/* Task/calendar/capacity/personal-time editors manage validated scoped drafts and aggregate their own dirty state. */}
                  <div data-autosave-ignore>{centralMode && activeProject ? <CentralProjectTasks projectId={activeProject.id} /> : <p>Zentrale Aufgabenplanung erfordert den zentralen Firmenmodus.</p>}</div>
                </TabsContent>
                {centralMode && (<TabsContent value="drawings" className="space-y-4"><div data-autosave-ignore>{activeProject ? <CentralProjectDrawings projectId={activeProject.id} /> : null}</div></TabsContent>)}
                <TabsContent value="team" className="space-y-4">
                  <Card>
                    <CardHeader>
                      <div className="flex justify-between items-center">
                        <CardTitle>Team-Mitglieder</CardTitle>
                        {!centralMode && <Button onClick={() => setShowAddMemberDialog(true)}>
                          <UserPlus className="h-4 w-4 mr-2" />
                          Mitarbeiter hinzufuegen
                        </Button>}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        {centralMode && activeProject ? <CentralProjectTeam key={JSON.stringify([user?.organizationId, user?.id, user?.role, activeProject.id])} projectId={activeProject.id} /> : activeProject?.teamMembers &&
                        activeProject.teamMembers.length > 0 ? (
                          <div className="grid gap-4">
                            {activeProject.teamMembers.map((member) => (
                              <Card key={member.id} className="p-4">
                                <div className="flex justify-between items-start">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <h4 className="font-medium">
                                        {member.name}
                                      </h4>
                                      <Badge
                                        variant={
                                          member.isExternal
                                            ? "secondary"
                                            : "default"
                                        }
                                      >
                                        {member.role}
                                      </Badge>
                                      {member.isExternal && (
                                        <Badge variant="outline">Extern</Badge>
                                      )}
                                    </div>
                                    <div className="text-sm text-muted-foreground space-y-1">
                                      {member.email && (
                                        <div className="flex items-center gap-1">
                                          <Mail className="h-3 w-3" />
                                          {member.email}
                                        </div>
                                      )}
                                      {member.phone && (
                                        <div className="flex items-center gap-1">
                                          <span>Tel:</span>
                                          {member.phone}
                                        </div>
                                      )}
                                      {member.hourlyRate &&
                                        member.hourlyRate > 0 && (
                                          <div>
                                            Stundensatz:{" "}
                                            {formatCurrency(member.hourlyRate)}
                                            /h
                                          </div>
                                        )}
                                      <div>
                                        Beigetreten:{" "}
                                        {new Date(
                                          member.joinedAt,
                                        ).toLocaleDateString("de-DE")}
                                      </div>
                                    </div>
                                  </div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      handleRemoveTeamMember(member.id)
                                    }
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </Card>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-8 text-muted-foreground">
                            <Users className="h-12 w-12 mx-auto mb-4" />
                            <p>Noch keine Team-Mitglieder hinzugefuegt</p>
                            <p className="text-sm">
                              Klicken Sie auf "Mitarbeiter hinzufuegen" um das
                              Team zu erweitanz
                            </p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </div>
            </DialogFrame>
          </Tabs>
        </MultiWindowDialog>

        {/* Add Team Member Dialog */}
        <MultiWindowDialog
          open={showAddMemberDialog}
          onOpenChange={setShowAddMemberDialog}
        >
          <DialogFrame
            title="Mitarbeiter hinzufuegen"
            width="max-w-3xl"
            modal={false}
            onClose={() => setShowAddMemberDialog(false)}
            footer={
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setShowAddMemberDialog(false)}
                >
                  Abbrechen
                </Button>
                <Button onClick={handleAddTeamMember}>Hinzufuegen</Button>
              </div>
            }
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="member-name">Name *</Label>
                <Input
                  id="member-name"
                  value={newMember.name || ""}
                  onChange={(e) =>
                    setNewMember({ ...newMember, name: e.target.value })
                  }
                  placeholder="Max Mustermann"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="member-role">Rolle *</Label>
                <Input
                  id="member-role"
                  value={newMember.role || ""}
                  onChange={(e) =>
                    setNewMember({ ...newMember, role: e.target.value })
                  }
                  placeholder="Projektleiter, Konstrukteur, Schweisser..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="member-email">E-Mail</Label>
                <Input
                  id="member-email"
                  type="email"
                  value={newMember.email || ""}
                  onChange={(e) =>
                    setNewMember({ ...newMember, email: e.target.value })
                  }
                  placeholder="max.mustermann@bauplan-buddy.de"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="member-phone">Telefon</Label>
                <Input
                  id="member-phone"
                  value={newMember.phone || ""}
                  onChange={(e) =>
                    setNewMember({ ...newMember, phone: e.target.value })
                  }
                  placeholder="+49 89 12345678"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="member-rate">Stundensatz (EUR)</Label>
                <Input
                  id="member-rate"
                  type="number"
                  value={newMember.hourlyRate || ""}
                  onChange={(e) =>
                    setNewMember({
                      ...newMember,
                      hourlyRate: Number(e.target.value),
                    })
                  }
                  placeholder="85"
                />
              </div>
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="member-external"
                  checked={newMember.isExternal || false}
                  onChange={(e) =>
                    setNewMember({ ...newMember, isExternal: e.target.checked })
                  }
                  className="rounded"
                />
                <Label htmlFor="member-external">Externer Mitarbeiter</Label>
              </div>
            </div>
          </DialogFrame>
        </MultiWindowDialog>
      </div>
    </LayoutWithSidebar>
  );
};

export default Projects;
