import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "@/hooks/use-toast";
import { ProjectService } from "@/services/projectService";
import { projectsApi } from '@/services/api/projects.api';
import { useAuth } from "@/contexts/AuthContext";
import {
  createEmptyProjectFormValues,
  ProjectCreationValues,
  ProjectOverview,
  normalizeProjectOverview,
  projectCreationError,
} from "@/components/project/projectOverview";

type UseProjectsPageStateOptions = {
  projects: ProjectOverview[];
  projectsPending?: boolean;
  loadLinkedProject?: boolean;
  refetchProjects: () => Promise<unknown>;
  onOpenProject: (project: ProjectOverview | null) => void;
  onProjectLifecycleSaved?: () => void;
};

export function useProjectsPageState({
  projects,
  projectsPending = false,
  loadLinkedProject = false,
  refetchProjects,
  onOpenProject,
  onProjectLifecycleSaved,
}: UseProjectsPageStateOptions) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const scope = JSON.stringify([user?.organizationId, user?.id, user?.role, user?.status, isAuthenticated, isLoading]);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const previousScope = useRef(scope);
  const mounted = useRef(true);
  const pendingCreation = useRef<object | null>(null);
  const pendingArchive = useRef<object | null>(null);
  const [isArchivingProject, setIsArchivingProject] = useState(false);
  const openProject = useRef(onOpenProject);
  openProject.current = onOpenProject;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectForm, setNewProjectForm] = useState<ProjectCreationValues>(
    () => createEmptyProjectFormValues(),
  );
  const [favoriteProjectIds, setFavoriteProjectIds] = useState<string[]>([]);
  useEffect(() => {
    if (previousScope.current === scope) return;
    previousScope.current = scope;
    pendingCreation.current = null;
    pendingArchive.current = null;
    setIsArchivingProject(false);
    setIsCreatingProject(false);
    setNewProjectForm(createEmptyProjectFormValues());
    setFavoriteProjectIds([]); setSearchTerm(''); setStatusFilter('all'); setActiveTab('overview');
    openProject.current(null);
  }, [scope]);

  const openProjectCreation = useCallback(() => {
    setActiveTab("create");
  }, []);

  const locationWantsCreate =
    (location.state as { openCreate?: boolean } | undefined)?.openCreate ===
    true;
  const locationWantsProjectId = (
    location.state as { openProjectId?: string } | undefined
  )?.openProjectId;

  useEffect(() => {
    if (locationWantsCreate) {
      openProjectCreation();
      navigate(location.pathname, { replace: true });
    }
  }, [locationWantsCreate, location.pathname, navigate, openProjectCreation]);

  useEffect(() => {
    if (!locationWantsProjectId || !isAuthenticated || isLoading) return;

    const project = projects.find((item) => item.id === locationWantsProjectId);
    if (project) {
      openProject.current(project);
      navigate(location.pathname, { replace: true });
      return;
    }
    if (projectsPending) return;
    if (!loadLinkedProject || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(locationWantsProjectId)) {
      navigate(location.pathname, { replace: true });
      return;
    }
    let active = true;
    void projectsApi.getById(locationWantsProjectId).then(loaded => {
      if (!active || currentScope.current !== scope) return;
      if (loaded.id !== locationWantsProjectId) throw new Error('project_reference_invalid');
      openProject.current(normalizeProjectOverview(loaded));
    }).catch(() => {
      if (active && currentScope.current === scope) toast({ title: 'Bauvorhaben nicht verfügbar', description: 'Bitte Verbindung und Projektzugriff prüfen.', variant: 'destructive' });
    }).finally(() => { if (active && currentScope.current === scope) navigate(location.pathname, { replace: true }); });
    return () => { active = false; };
  }, [
    locationWantsProjectId,
    navigate,
    location.pathname,
    projects,
    projectsPending,
    loadLinkedProject,
    isAuthenticated,
    isLoading,
    scope,
  ]);

  useEffect(() => {
    const handleNewProject = () => openProjectCreation();
    window.addEventListener(
      "app:new-project",
      handleNewProject as EventListener,
    );
    return () => {
      window.removeEventListener(
        "app:new-project",
        handleNewProject as EventListener,
      );
    };
  }, [openProjectCreation]);

  const toggleFavoriteProject = useCallback((projectId: string) => {
    setFavoriteProjectIds((prev) => {
      if (prev.includes(projectId)) {
        return prev.filter((id) => id !== projectId);
      }
      return [projectId, ...prev.filter((id) => id !== projectId)];
    });
  }, []);

  const favoriteProjectIdSet = useMemo(
    () => new Set(favoriteProjectIds),
    [favoriteProjectIds],
  );

  const favoriteProjects = useMemo(() => {
    const projectById = new Map(
      projects.map((project) => [project.id, project] as const),
    );
    return favoriteProjectIds
      .map((id) => projectById.get(id))
      .filter((project): project is ProjectOverview => Boolean(project));
  }, [favoriteProjectIds, projects]);

  const visibleFavoriteProjects = useMemo(
    () => favoriteProjects.slice(0, 6),
    [favoriteProjects],
  );

  const hiddenFavoriteCount =
    favoriteProjects.length - visibleFavoriteProjects.length;

  const filteredProjects = useMemo(() => {
    const normalizedSearchTerm = searchTerm.toLowerCase();
    return projects.filter((project) => {
      const matchesSearch =
        (project.name || "").toLowerCase().includes(normalizedSearchTerm) ||
        (project.customer || "").toLowerCase().includes(normalizedSearchTerm) ||
        (project.location || "").toLowerCase().includes(normalizedSearchTerm) ||
        (project.id || "").toLowerCase().includes(normalizedSearchTerm);

      const matchesStatus =
        statusFilter === "all" ? project.status !== 'archived' : project.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [projects, searchTerm, statusFilter]);

  const resetProjectForm = useCallback(() => {
    setNewProjectForm(createEmptyProjectFormValues());
  }, []);

  const updateProjectFormField = useCallback(
    <K extends keyof ProjectCreationValues>(
      field: K,
      value: ProjectCreationValues[K],
    ) => {
      setNewProjectForm((prev) => ({
        ...prev,
        [field]: value,
      }));
    },
    [],
  );

  const handleCreateProject = useCallback(async () => {
    if (!mounted.current || currentScope.current !== scope || pendingCreation.current) return;
    const validationError = projectCreationError(newProjectForm);
    if (!isAuthenticated || isLoading || !user?.organizationId || !user.id || user.status !== 'ACTIVE' || !['ADMIN', 'MANAGER'].includes(user.role) || validationError) {
      toast({
        title: "Fehler",
        description: validationError || 'Aktives Firmenkonto mit Projektberechtigung erforderlich.',
        variant: "destructive",
      });
      return;
    }
    const attempt = {};
    pendingCreation.current = attempt;
    const isCurrent = () => mounted.current && currentScope.current === scope && pendingCreation.current === attempt;
    try {
      setIsCreatingProject(true);
      await ProjectService.create({
        name: newProjectForm.name.trim(),
        customerId: newProjectForm.customerId.trim(),
        customerName: newProjectForm.customer.trim(),
        address: newProjectForm.location.trim(),
        budget: Number(newProjectForm.budget) || 0,
        startDate: newProjectForm.startDate,
        endDate: newProjectForm.endDate,
        description: newProjectForm.description.trim(),
      });
      if (!isCurrent()) return;
      toast({
        title: "Projekt erstellt",
        description: `Das Projekt "${newProjectForm.name.trim()}" wurde erfolgreich angelegt.`,
      });

      resetProjectForm();
      setActiveTab("overview");
      try {
        const refreshed = await refetchProjects();
        if (refreshed && typeof refreshed === 'object' && 'error' in refreshed && refreshed.error) throw refreshed.error;
      } catch {
        if (isCurrent()) toast({ title: 'Projekt gespeichert – Liste noch nicht aktualisiert', description: 'Bitte die Projektliste erneut laden. Das Projekt nicht nochmals anlegen.' });
      }
    } catch (error) {
      if (!isCurrent()) return;
      console.error("Failed to create project:", error);
      toast({
        variant: "destructive",
        title: "Fehler",
        description: "Die Speicherung konnte nicht bestätigt werden. Ihre Eingaben bleiben erhalten. Bitte die Projektliste prüfen, bevor Sie erneut speichern.",
      });
    } finally {
      if (isCurrent()) { pendingCreation.current = null; setIsCreatingProject(false); }
    }
  }, [newProjectForm, refetchProjects, resetProjectForm, scope, user, isAuthenticated, isLoading]);

  const handleProjectArchive = useCallback(async (project: ProjectOverview, restore = false) => {
    if (!mounted.current || currentScope.current !== scope || pendingArchive.current) return;
    if (!isAuthenticated || isLoading || user?.status !== 'ACTIVE' || !user.id || !user.organizationId || !['ADMIN', 'MANAGER'].includes(user.role)) return;
    if (!confirm(restore ? `Projekt "${project.name}" aus dem Archiv wiederherstellen?` : `Projekt "${project.name}" archivieren? Belege und Kosten bleiben erhalten.`)) return;
    const attempt = {};
    pendingArchive.current = attempt;
    const isCurrent = () => mounted.current && currentScope.current === scope && pendingArchive.current === attempt;
    setIsArchivingProject(true);
    try {
      const saved = await (restore ? ProjectService.restore(project.id) : ProjectService.archive(project.id));
      if (!saved) throw new Error('Projekt nicht gefunden.');
      if (!isCurrent()) return;
      onProjectLifecycleSaved?.();
      openProject.current(null);
      toast({ title: restore ? 'Projekt wiederhergestellt' : 'Projekt archiviert', description: 'Gespeichert. Belege und Arbeitszeiten bleiben erhalten.' });
      try {
        const refreshed = await refetchProjects();
        if (refreshed && typeof refreshed === 'object' && 'error' in refreshed && refreshed.error) throw refreshed.error;
      } catch {
        if (isCurrent()) toast({ title: 'Archiv gespeichert – Liste noch nicht aktualisiert', description: 'Bitte die Projektliste erneut laden.' });
      }
    } catch {
      if (isCurrent()) toast({ variant: 'destructive', title: 'Archivänderung nicht bestätigt', description: 'Bitte die Projektliste erneut laden und den Stand prüfen, bevor Sie die Aktion wiederholen.' });
    } finally {
      if (isCurrent()) { pendingArchive.current = null; setIsArchivingProject(false); }
    }
  }, [scope, user, isAuthenticated, isLoading, refetchProjects, onProjectLifecycleSaved]);

  return {
    handleProjectArchive,
    isArchivingProject,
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
    openProjectCreation,
    favoriteProjectIdSet,
    visibleFavoriteProjects,
    hiddenFavoriteCount,
    filteredProjects,
    toggleFavoriteProject,
  };
}
