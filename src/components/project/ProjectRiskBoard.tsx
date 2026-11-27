import { useLayoutEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { assessProjectRisk, emptyProjectBufferPlan } from "@/domain/projectRisk";
import type { ProjectBufferPlan, ProjectRisk, ProjectRiskCatalogItem, ProjectRiskCategory, ProjectRiskLevel, WorkspaceItem } from "@/domain/workspace";

type Props = {
  projects: WorkspaceItem[];
  catalog: ProjectRiskCatalogItem[];
  onSaveBuffers: (projectId: string, buffers: ProjectBufferPlan) => boolean;
  onSaveRisk: (projectId: string, risk: ProjectRisk) => boolean;
  onDeleteRisk: (projectId: string, riskId: string) => boolean;
  onSaveCatalogItem: (item: ProjectRiskCatalogItem) => boolean;
  onDeleteCatalogItem: (itemId: string) => boolean;
};

const categoryLabels: Record<ProjectRiskCategory, string> = { technical: "Technik", delivery: "Lieferung", capacity: "Kapazitaet", weather: "Wetter", external: "Fremdleistung" };
const categories = Object.keys(categoryLabels) as ProjectRiskCategory[];
const levels: ProjectRiskLevel[] = ["Niedrig", "Mittel", "Hoch", "Kritisch"];

const newCatalog = (): ProjectRiskCatalogItem => ({ id: "", title: "", category: "technical", defaultLevel: "Mittel", defaultImpactDays: 0, defaultImpactHours: 0 });
const newRisk = (): ProjectRisk => ({ id: "", title: "", category: "technical", level: "Mittel", status: "Offen", phaseIds: [], impactDays: 0, impactHours: 0, reason: "", countermeasure: "", owner: "", identifiedAt: new Date().toISOString() });

export default function ProjectRiskBoard({ projects, catalog, onSaveBuffers, onSaveRisk, onDeleteRisk, onSaveCatalogItem, onDeleteCatalogItem }: Props) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const project = projects.find((item) => item.id === projectId) ?? projects[0] ?? null;
  const [buffers, setBuffers] = useState<ProjectBufferPlan>(project?.projectBuffers ?? emptyProjectBufferPlan);
  const [catalogDraft, setCatalogDraft] = useState(newCatalog);
  const [riskDraft, setRiskDraft] = useState(newRisk);
  const persistedPhaseDays = project?.projectBuffers?.phaseDays ?? emptyProjectBufferPlan.phaseDays;
  const persistedDeliveryDays = project?.projectBuffers?.deliveryDays ?? emptyProjectBufferPlan.deliveryDays;
  const persistedProjectDays = project?.projectBuffers?.projectDays ?? emptyProjectBufferPlan.projectDays;
  const persistedCapacityHours = project?.projectBuffers?.capacityHours ?? emptyProjectBufferPlan.capacityHours;
  const persistedManagementReserveDays = project?.projectBuffers?.managementReserveDays ?? emptyProjectBufferPlan.managementReserveDays;
  useLayoutEffect(() => {
    setBuffers({
      phaseDays: persistedPhaseDays,
      deliveryDays: persistedDeliveryDays,
      projectDays: persistedProjectDays,
      capacityHours: persistedCapacityHours,
      managementReserveDays: persistedManagementReserveDays,
    });
  }, [
    project?.id,
    persistedPhaseDays,
    persistedDeliveryDays,
    persistedProjectDays,
    persistedCapacityHours,
    persistedManagementReserveDays,
  ]);
  const assessment = useMemo(() => project ? assessProjectRisk(project) : null, [project]);
  const setBuffer = (key: keyof ProjectBufferPlan, value: string) => setBuffers((current) => ({ ...current, [key]: Math.max(0, Number(value)) }));
  const phaseBindingRequired = riskDraft.category === "weather" || riskDraft.category === "external";
  const applyCatalog = (id: string) => {
    const item = catalog.find((candidate) => candidate.id === id);
    setRiskDraft((current) => item ? ({ ...current, catalogItemId: item.id, title: item.title, category: item.category, level: item.defaultLevel, impactDays: item.defaultImpactDays, impactHours: item.defaultImpactHours, phaseIds: [] }) : ({ ...current, catalogItemId: undefined }));
  };
  return (
    <Card>
      <CardHeader className="gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div><div className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-muted-foreground"/><CardTitle className="text-lg">Risiken und Puffer</CardTitle></div><p className="mt-1 text-sm text-muted-foreground">Nachvollziehbare Termin-, Liefer- und Kapazitaetsrisiken mit konkreter Massnahme.</p></div>
        {projects.length ? <label className="space-y-1 text-xs font-medium">Projekt<select aria-label="Projekt fuer Risikosteuerung" className="flex h-10 min-w-64 max-w-full rounded-md border border-input bg-background px-3 text-sm" value={project?.id ?? ""} onChange={(event) => setProjectId(event.target.value)}>{projects.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.title}</option>)}</select></label> : null}
      </CardHeader>
      <CardContent className="space-y-6">
        {!project ? <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">Legen Sie zuerst ein Projekt an.</p> : <>
          <section className="space-y-3"><div><h3 className="font-medium">Getrennte Pufferbudgets</h3><p className="text-xs text-muted-foreground">Managementreserve wird nicht in den operativen Puffern versteckt.</p></div><div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{([ ["phaseDays","Phasenpuffer (Tage)"], ["deliveryDays","Lieferpuffer (Tage)"], ["projectDays","Projektpuffer (Tage)"], ["capacityHours","Kapazitaetspuffer (h)"], ["managementReserveDays","Managementreserve (Tage)"] ] as const).map(([key,label]) => <label key={key} className="space-y-1 text-xs font-medium">{label}<Input aria-label={label} type="number" min={0} max={key === "capacityHours" ? 100000 : 365} step="0.5" value={buffers[key]} onChange={(event) => setBuffer(key,event.target.value)}/></label>)}</div><Button type="button" variant="outline" onClick={() => onSaveBuffers(project.id,buffers)}>Puffer speichern</Button></section>
          {assessment ? <section className="space-y-2"><div className="flex flex-wrap gap-2"><Badge variant={assessment.endDateAtRisk ? "destructive" : "outline"}>{assessment.endDateAtRisk ? "Endtermin gefaehrdet" : "Endtermin innerhalb der Reserve"}</Badge><Badge variant="outline">Phasenrest {assessment.phaseRemaining} T</Badge><Badge variant="outline">Lieferrest {assessment.deliveryRemaining} T</Badge><Badge variant="outline">Projektrest {assessment.projectRemaining} T</Badge><Badge variant="outline">Kapazitaetsrest {assessment.capacityRemaining} h</Badge><Badge variant="outline">Managementreserve {assessment.reserveRemaining} T</Badge></div>{assessment.warnings.map((warning) => <p key={warning} role="alert" className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive"><AlertTriangle className="h-4 w-4 shrink-0"/>{warning}</p>)}</section> : null}
          <section className="space-y-3"><h3 className="font-medium">Risikokatalog</h3><div className="grid gap-2 md:grid-cols-2">{catalog.map((item) => <div key={item.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"><span className="min-w-0 truncate">{item.title} · {categoryLabels[item.category]} · {item.defaultLevel}</span><Button size="icon" variant="ghost" aria-label={`${item.title} aus Katalog loeschen`} onClick={() => window.confirm(`Katalogeintrag ${item.title} loeschen?`) && onDeleteCatalogItem(item.id)}><Trash2 className="h-4 w-4"/></Button></div>)}</div><form className="grid gap-2 md:grid-cols-[minmax(180px,1fr)_160px_130px_110px_110px_auto] md:items-end" onSubmit={(event) => { event.preventDefault(); if (onSaveCatalogItem(catalogDraft)) setCatalogDraft(newCatalog()); }}><label className="space-y-1 text-xs font-medium">Vorlage<Input aria-label="Risikovorlage" required maxLength={160} value={catalogDraft.title} onChange={(event) => setCatalogDraft((current) => ({...current,title:event.target.value}))}/></label><label className="space-y-1 text-xs font-medium">Kategorie<select aria-label="Kategorie der Risikovorlage" className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={catalogDraft.category} onChange={(event) => setCatalogDraft((current) => ({...current,category:event.target.value as ProjectRiskCategory}))}>{categories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></label><label className="space-y-1 text-xs font-medium">Stufe<select aria-label="Stufe der Risikovorlage" className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={catalogDraft.defaultLevel} onChange={(event) => setCatalogDraft((current) => ({...current,defaultLevel:event.target.value as ProjectRiskLevel}))}>{levels.map((level) => <option key={level}>{level}</option>)}</select></label><label className="space-y-1 text-xs font-medium">Tage<Input aria-label="Standard-Auswirkung in Tagen" type="number" min={0} max={365} value={catalogDraft.defaultImpactDays} onChange={(event) => setCatalogDraft((current) => ({...current,defaultImpactDays:Number(event.target.value)}))}/></label><label className="space-y-1 text-xs font-medium">Stunden<Input aria-label="Standard-Auswirkung in Stunden" type="number" min={0} max={100000} value={catalogDraft.defaultImpactHours} onChange={(event) => setCatalogDraft((current) => ({...current,defaultImpactHours:Number(event.target.value)}))}/></label><Button type="submit" size="icon" aria-label="Risikovorlage anlegen"><Plus className="h-4 w-4"/></Button></form></section>
          <section className="space-y-3"><h3 className="font-medium">Projektrisiken</h3>{(project.projectRisks ?? []).map((risk) => <div key={risk.id} className="grid gap-2 rounded-md border p-3 text-sm md:grid-cols-[minmax(0,1fr)_160px_auto] md:items-center"><div><p className="font-medium">{risk.title} · {categoryLabels[risk.category]} · {risk.level}</p><p className="text-xs text-muted-foreground">Grund: {risk.reason} · Massnahme: {risk.countermeasure} · Verantwortlich: {risk.owner}</p></div><select aria-label={`Status von ${risk.title}`} className="h-9 rounded-md border bg-background px-2" value={risk.status} onChange={(event) => onSaveRisk(project.id,{...risk,status:event.target.value as ProjectRisk["status"]})}>{["Offen","In Bearbeitung","Erledigt"].map((status) => <option key={status}>{status}</option>)}</select><Button size="icon" variant="ghost" aria-label={`${risk.title} loeschen`} onClick={() => window.confirm(`Risiko ${risk.title} loeschen?`) && onDeleteRisk(project.id,risk.id)}><Trash2 className="h-4 w-4"/></Button></div>)}
            <form className="grid gap-3 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => { event.preventDefault(); if (onSaveRisk(project.id,riskDraft)) setRiskDraft(newRisk()); }}><label className="space-y-1 text-xs font-medium">Katalogvorlage<select aria-label="Katalogvorlage fuer Projektrisiko" className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={riskDraft.catalogItemId ?? ""} onChange={(event) => applyCatalog(event.target.value)}><option value="">Ohne Vorlage</option>{catalog.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label className="space-y-1 text-xs font-medium">Risiko<Input aria-label="Projektrisiko" required maxLength={160} value={riskDraft.title} onChange={(event) => setRiskDraft((current) => ({...current,title:event.target.value}))}/></label><label className="space-y-1 text-xs font-medium">Kategorie<select aria-label="Kategorie des Projektrisikos" className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={riskDraft.category} onChange={(event) => setRiskDraft((current) => ({...current,category:event.target.value as ProjectRiskCategory,phaseIds:[]}))}>{categories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}</select></label><label className="space-y-1 text-xs font-medium">Risikostufe<select aria-label="Risikostufe" className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={riskDraft.level} onChange={(event) => setRiskDraft((current) => ({...current,level:event.target.value as ProjectRiskLevel}))}>{levels.map((level) => <option key={level}>{level}</option>)}</select></label>{phaseBindingRequired ? <label className="space-y-1 text-xs font-medium">Betroffene Phase<select aria-label="Betroffene Projektphase" required className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={riskDraft.phaseIds[0] ?? ""} onChange={(event) => setRiskDraft((current) => ({...current,phaseIds:event.target.value ? [event.target.value] : []}))}><option value="">Bitte auswaehlen</option>{(project.projectPhases ?? []).map((phase) => <option key={phase.id} value={phase.id}>{phase.name}</option>)}</select></label> : null}<label className="space-y-1 text-xs font-medium">Auswirkung Tage<Input aria-label="Risikoauswirkung in Tagen" type="number" min={0} max={365} value={riskDraft.impactDays} onChange={(event) => setRiskDraft((current) => ({...current,impactDays:Number(event.target.value)}))}/></label><label className="space-y-1 text-xs font-medium">Auswirkung Stunden<Input aria-label="Risikoauswirkung in Stunden" type="number" min={0} max={100000} value={riskDraft.impactHours} onChange={(event) => setRiskDraft((current) => ({...current,impactHours:Number(event.target.value)}))}/></label><label className="space-y-1 text-xs font-medium">Grund<Input aria-label="Risikogrund" required maxLength={500} value={riskDraft.reason} onChange={(event) => setRiskDraft((current) => ({...current,reason:event.target.value}))}/></label><label className="space-y-1 text-xs font-medium">Gegenmassnahme<Input aria-label="Risiko-Gegenmassnahme" required maxLength={500} value={riskDraft.countermeasure} onChange={(event) => setRiskDraft((current) => ({...current,countermeasure:event.target.value}))}/></label><label className="space-y-1 text-xs font-medium">Verantwortlich<Input aria-label="Risikoverantwortlich" required maxLength={120} value={riskDraft.owner} onChange={(event) => setRiskDraft((current) => ({...current,owner:event.target.value}))}/></label><Button type="submit" className="sm:col-span-2 lg:col-span-3" disabled={phaseBindingRequired && !riskDraft.phaseIds.length}>Risiko erfassen</Button></form>
          </section>
        </>}
      </CardContent>
    </Card>
  );
}
