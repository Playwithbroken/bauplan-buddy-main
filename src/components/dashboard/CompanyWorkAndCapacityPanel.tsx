import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BriefcaseBusiness, CheckCircle2, Clock, RefreshCw, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { projectsApi, type Project, type ProjectStats } from '@/services/api/projects.api';
import { getProjectHours, type ProjectHoursReport } from '@/services/api/projectHours.api';
import { formatPlanMinutes, getProjectCapacity, type CapacityMember, type CapacityReport } from '@/services/api/projectCapacity.api';
import { getEnvVar } from '@/utils/env';

interface ProjectWorkRow {
  project: Project;
  stats: ProjectStats | null;
  hours: ProjectHoursReport | null;
  capacity: CapacityReport | null;
}

const statusLabels: Record<string, string> = {
  planning: 'In Planung',
  active: 'Aktiv / Im Bau',
  'on-hold': 'Pausiert',
  completed: 'Abgeschlossen',
  cancelled: 'Storniert',
  archived: 'Archiviert',
};

const toHours = (minutes: number | null | undefined) =>
  typeof minutes === 'number' && Number.isFinite(minutes) ? Math.round((minutes / 60) * 10) / 10 : 0;

export function CompanyWorkAndCapacityPanel({
  organizationId,
  viewerId,
  forceEnable = false,
}: {
  organizationId: string;
  viewerId?: string;
  forceEnable?: boolean;
}) {
  const apiEnabled = forceEnable || getEnvVar('VITE_USE_API', 'false') === 'true';
  const [rows, setRows] = useState<ProjectWorkRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!apiEnabled || !organizationId) return;
    setLoading(true);
    try {
      const projects = await projectsApi.getAll();
      if (!Array.isArray(projects)) return;
      const activeSubset = projects.slice(0, 12);
      const enriched = await Promise.all(
        activeSubset.map(async (project): Promise<ProjectWorkRow> => {
          const [stats, hours, capacity] = await Promise.all([
            projectsApi.getStats(project.id).catch(() => null),
            viewerId
              ? getProjectHours(project.id, organizationId, viewerId, 'PROJECT').catch(() => null)
              : Promise.resolve(null),
            getProjectCapacity(project.id, undefined, 14).catch(() => null),
          ]);
          return { project, stats, hours, capacity };
        }),
      );
      setRows(enriched);
      setLoaded(true);
    } catch {
      // Keep dashboard resilient if project service is unreachable in isolated modes
    } finally {
      setLoading(false);
    }
  }, [apiEnabled, organizationId, viewerId]);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = useMemo(() => {
    let activeProjects = 0;
    let planningProjects = 0;
    let completedProjects = 0;
    let totalTasks = 0;
    let completedTasks = 0;
    let overdueTasks = 0;
    let plannedMinutes = 0;
    let approvedMinutes = 0;
    let pendingMinutes = 0;

    for (const { project, stats, hours } of rows) {
      if (project.status === 'active') activeProjects += 1;
      else if (project.status === 'planning') planningProjects += 1;
      else if (project.status === 'completed') completedProjects += 1;

      if (stats) {
        totalTasks += stats.totalTasks;
        completedTasks += stats.completedTasks;
        overdueTasks += stats.overdueTasks;
      }
      if (hours) {
        plannedMinutes += hours.plan.budgetMinutes ?? hours.plan.knownMinutes ?? 0;
        approvedMinutes += hours.actual.approved.minutes;
        pendingMinutes += hours.actual.pending.minutes;
      }
    }

    const memberMap = new Map<string, CapacityMember>();
    for (const { capacity } of rows) {
      if (!capacity) continue;
      for (const m of capacity.members) {
        const existing = memberMap.get(m.userId);
        if (!existing || (m.availableMinutes !== null && existing.availableMinutes === null)) {
          memberMap.set(m.userId, m);
        }
      }
    }
    const members = Array.from(memberMap.values());
    const availableCapMinutes = members.reduce((sum, m) => sum + (m.availableMinutes ?? 0), 0);
    const plannedCapMinutes = members.reduce((sum, m) => sum + m.plannedMinutes, 0);
    const overloadCapMinutes = members.reduce((sum, m) => sum + (m.overloadMinutes ?? 0), 0);
    const overloadMembers = members.filter((m) => (m.overloadMinutes ?? 0) > 0).length;
    const utilizationPct =
      availableCapMinutes > 0 ? Math.round((plannedCapMinutes / availableCapMinutes) * 100) : null;
    const taskCompletionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      activeProjects,
      planningProjects,
      completedProjects,
      totalProjects: rows.length,
      totalTasks,
      completedTasks,
      openTasks: Math.max(0, totalTasks - completedTasks),
      overdueTasks,
      taskCompletionPct,
      plannedMinutes,
      approvedMinutes,
      pendingMinutes,
      members,
      availableCapMinutes,
      plannedCapMinutes,
      overloadCapMinutes,
      overloadMembers,
      utilizationPct,
    };
  }, [rows]);

  const projectChartData = useMemo(
    () =>
      rows.map(({ project, stats, hours }) => ({
        name: project.name.length > 18 ? `${project.name.slice(0, 16)}…` : project.name,
        fullName: project.name,
        planHours: toHours(hours?.plan.budgetMinutes ?? hours?.plan.knownMinutes ?? 0),
        approvedHours: toHours(hours?.actual.approved.minutes ?? 0),
        pendingHours: toHours(hours?.actual.pending.minutes ?? 0),
        tasksDone: stats?.completedTasks ?? 0,
        tasksOpen: Math.max(0, (stats?.totalTasks ?? 0) - (stats?.completedTasks ?? 0)),
      })),
    [rows],
  );

  const memberChartData = useMemo(
    () =>
      summary.members.map((m) => ({
        name: m.name.length > 16 ? `${m.name.slice(0, 14)}…` : m.name,
        fullName: m.name,
        availableHours: toHours(m.availableMinutes ?? 0),
        plannedHours: toHours(m.plannedMinutes),
        overloadHours: toHours(m.overloadMinutes ?? 0),
      })),
    [summary.members],
  );

  if (!apiEnabled || (!loaded && !loading)) return null;

  return (
    <section aria-label="Arbeiten und Kapazitäten in der Firma" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Arbeiten, Projekte & Team-Kapazitäten</h2>
          <p className="text-xs text-muted-foreground">
            Live-Übersicht über laufende Baustellen, Aufgabenfortschritt, gebuchte Arbeitsstunden und Mitarbeiter-Auslastung (14-Tage-Horizont).
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void load()}>
          <RefreshCw className={loading ? 'mr-2 h-4 w-4 animate-spin' : 'mr-2 h-4 w-4'} />
          Kapazitäten aktualisieren
        </Button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm font-medium text-muted-foreground">
              <span>Projekte & Baustellen</span>
              <BriefcaseBusiness className="h-4 w-4 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {summary.activeProjects} aktiv <span className="text-sm font-normal text-muted-foreground">/ {summary.totalProjects} gesamt</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.planningProjects} in Planung · {summary.completedProjects} abgeschlossen
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm font-medium text-muted-foreground">
              <span>Aufgaben & Arbeiten</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {summary.completedTasks} / {summary.totalTasks} <span className="text-sm font-normal text-muted-foreground">({summary.taskCompletionPct} %)</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {summary.openTasks} offen ·{' '}
              <span className={summary.overdueTasks > 0 ? 'font-medium text-destructive' : ''}>
                {summary.overdueTasks} überfällig
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm font-medium text-muted-foreground">
              <span>Arbeitsstunden (Plan vs. Ist)</span>
              <Clock className="h-4 w-4 text-blue-600" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">{formatPlanMinutes(summary.approvedMinutes)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Planbudget: {formatPlanMinutes(summary.plannedMinutes)} · Offen: {formatPlanMinutes(summary.pendingMinutes)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm font-medium text-muted-foreground">
              <span>Team-Kapazität (14 Tage)</span>
              <Users className="h-4 w-4 text-amber-600" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {summary.utilizationPct !== null ? `${summary.utilizationPct} %` : formatPlanMinutes(summary.plannedCapMinutes)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatPlanMinutes(summary.plannedCapMinutes)} verplant von {formatPlanMinutes(summary.availableCapMinutes)} verfügbar
              {summary.overloadMembers > 0 ? ` · ${summary.overloadMembers} mit Überlast` : ''}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 2 Interactive Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="text-base">Projekt-Arbeitsstunden: Planbudget vs. Ist-Stunden</CardTitle>
            <p className="text-xs text-muted-foreground">
              Gegenüberstellung von geplantem Aufgabenbudget (Std.), freigegebenen Ist-Stunden und offenen Zeitbuchungen je Projekt.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-teal-600" />
                Plan-Budget (h)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-blue-600" />
                Ist freigegeben (h)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-amber-500" />
                Ist offen (h)
              </span>
            </div>
            <div className="h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis width={48} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickFormatter={(v) => `${v} h`} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value, name) => [
                      `${value} h`,
                      name === 'planHours' ? 'Plan-Budget' : name === 'approvedHours' ? 'Ist freigegeben' : 'Ist offen',
                    ]}
                    contentStyle={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: 8 }}
                  />
                  <Bar dataKey="planHours" fill="#0d9488" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="approvedHours" fill="#2563eb" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="pendingHours" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="text-base">Mitarbeiter-Kapazität & Auslastung (14 Tage)</CardTitle>
            <p className="text-xs text-muted-foreground">
              Verfügbare Arbeitszeit im 14-Tage-Fenster im Vergleich zu verplanten Aufgabenstunden über alle offenen Firmenprojekte.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-slate-500" />
                Verfügbar (h)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-teal-600" />
                Verplant (h)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-rose-600" />
                Überlast (h)
              </span>
            </div>
            <div className="h-64 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={memberChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis width={48} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickFormatter={(v) => `${v} h`} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value, name) => [
                      `${value} h`,
                      name === 'availableHours' ? 'Verfügbar' : name === 'plannedHours' ? 'Verplant' : 'Überlast',
                    ]}
                    contentStyle={{ background: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: 8 }}
                  />
                  <Bar dataKey="availableHours" fill="#64748b" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="plannedHours" fill="#0d9488" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="overloadHours" fill="#e11d48" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Table 1: Projektarbeiten, Aufgaben & Stunden */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-base">Tabelle: Laufende Arbeiten, Aufgaben & Stunden je Projekt</CardTitle>
            <p className="text-xs text-muted-foreground">
              Detaillierte Übersicht aller Projekte mit Aufgabenstand, Plan-Stundenbudget, freigegebenen Ist-Stunden und Teamgröße.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/projects">Alle Projekte verwalten</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b bg-muted/30">
                <tr>
                  <th className="p-3 text-left font-medium">Projekt / Kunde</th>
                  <th className="p-3 text-left font-medium">Status</th>
                  <th className="p-3 text-left font-medium">Aufgaben (Erledigt / Offen)</th>
                  <th className="p-3 text-right font-medium">Stundenbudget (Plan)</th>
                  <th className="p-3 text-right font-medium">Ist-Stunden (Freigegeben)</th>
                  <th className="p-3 text-right font-medium">Offene Zeit</th>
                  <th className="p-3 text-center font-medium">Team</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ project, stats, hours }) => {
                  const total = stats?.totalTasks ?? 0;
                  const done = stats?.completedTasks ?? 0;
                  const overdue = stats?.overdueTasks ?? 0;
                  const pct = stats?.taskCompletionPercent ?? (total > 0 ? Math.round((done / total) * 100) : 0);
                  const planMin = hours?.plan.budgetMinutes ?? hours?.plan.knownMinutes ?? null;
                  const appMin = hours?.actual.approved.minutes ?? 0;
                  const pendMin = hours?.actual.pending.minutes ?? 0;
                  return (
                    <tr key={project.id} className="border-b last:border-0 hover:bg-muted/10">
                      <td className="p-3">
                        <p className="font-medium text-foreground">{project.name}</p>
                        <p className="text-xs text-muted-foreground">{project.customerName || 'Firmenprojekt'}</p>
                      </td>
                      <td className="p-3">
                        <Badge variant={project.status === 'active' ? 'default' : 'outline'}>
                          {statusLabels[project.status] ?? project.status}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span>
                            {done} / {total} erledigt ({pct} %)
                          </span>
                          {overdue > 0 ? <span className="font-medium text-destructive">{overdue} überfällig</span> : null}
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
                          <div className="h-full bg-emerald-600 transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                      </td>
                      <td className="p-3 text-right tabular-nums">{formatPlanMinutes(planMin)}</td>
                      <td className="p-3 text-right font-medium tabular-nums">{formatPlanMinutes(appMin)}</td>
                      <td className="p-3 text-right tabular-nums text-amber-700 dark:text-amber-400">
                        {formatPlanMinutes(pendMin)}
                      </td>
                      <td className="p-3 text-center tabular-nums">{stats?.teamMembers ?? '–'} Pers.</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Table 2: Mitarbeiter-Kapazitäten & Auslastung */}
      {summary.members.length > 0 ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Tabelle: Mitarbeiter-Kapazitäten & Auslastung (14-Tage-Vorschau)</CardTitle>
            <p className="text-xs text-muted-foreground">
              Kapazitätsabgleich je Mitarbeiter über alle offenen Projekte Ihrer Firma (inkl. verfügbarer Stunden, verplanter Aufgaben und Überlastwarnung).
            </p>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="border-b bg-muted/30">
                  <tr>
                    <th className="p-3 text-left font-medium">Mitarbeiter</th>
                    <th className="p-3 text-left font-medium">Status</th>
                    <th className="p-3 text-right font-medium">Verfügbar (14 Tage)</th>
                    <th className="p-3 text-right font-medium">Verplant (Alle Projekte)</th>
                    <th className="p-3 text-right font-medium">Freie Kapazität / Überlast</th>
                    <th className="p-3 text-left font-medium">Auslastungsgrad</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.members.map((m) => {
                    const avail = m.availableMinutes;
                    const planned = m.plannedMinutes;
                    const overload = m.overloadMinutes ?? 0;
                    const free = avail !== null ? Math.max(0, avail - planned) : null;
                    const util = avail && avail > 0 ? Math.round((planned / avail) * 100) : null;
                    return (
                      <tr key={m.userId} className="border-b last:border-0 hover:bg-muted/10">
                        <td className="p-3 font-medium">{m.name}</td>
                        <td className="p-3">
                          <Badge variant={overload > 0 ? 'destructive' : m.memberActive ? 'outline' : 'secondary'}>
                            {overload > 0 ? 'Überlast' : m.memberActive ? 'Eingeplant' : 'Inaktiv'}
                          </Badge>
                        </td>
                        <td className="p-3 text-right tabular-nums">{formatPlanMinutes(avail)}</td>
                        <td className="p-3 text-right font-medium tabular-nums">{formatPlanMinutes(planned)}</td>
                        <td className="p-3 text-right tabular-nums">
                          {overload > 0 ? (
                            <span className="font-semibold text-destructive">+{formatPlanMinutes(overload)} Überlast</span>
                          ) : free !== null ? (
                            <span className="text-emerald-700 dark:text-emerald-400">{formatPlanMinutes(free)} frei</span>
                          ) : (
                            <span className="text-muted-foreground">Kein Arbeitszeitprofil</span>
                          )}
                        </td>
                        <td className="min-w-44 p-3">
                          {util !== null ? (
                            <div>
                              <div className="flex justify-between text-xs">
                                <span className="font-medium">{util} %</span>
                                <span className="text-muted-foreground">
                                  {m.unallocatedTasks > 0 ? `${m.unallocatedTasks} Aufg. ohne Datum` : 'Vollständig terminiert'}
                                </span>
                              </div>
                              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-muted">
                                <div
                                  className={`h-full transition-all ${
                                    util > 100 ? 'bg-destructive' : util >= 85 ? 'bg-amber-500' : 'bg-teal-600'
                                  }`}
                                  style={{ width: `${Math.min(100, util)}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Wochenprofil im Projekt hinterlegen</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}
export default CompanyWorkAndCapacityPanel;
