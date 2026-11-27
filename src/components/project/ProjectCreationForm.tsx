import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectCreationValues } from "@/components/project/projectOverview";
import { BusinessPartnerCustomerSelect } from "@/components/business-partner/BusinessPartnerCustomerSelect";

interface ProjectCreationFormProps {
  values: ProjectCreationValues;
  isSubmitting?: boolean;
  onCancel: () => void;
  onFieldChange: <K extends keyof ProjectCreationValues>(
    field: K,
    value: ProjectCreationValues[K],
  ) => void;
  onSubmit: () => void;
}

export function ProjectCreationForm({
  values,
  isSubmitting = false,
  onCancel,
  onFieldChange,
  onSubmit,
}: ProjectCreationFormProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Neues Projekt anlegen</CardTitle>
        <CardDescription>Erstellen Sie ein neues Bauprojekt</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-6" onSubmit={event => { event.preventDefault(); if (!isSubmitting) onSubmit(); }}>
        <fieldset disabled={isSubmitting} className="min-w-0 space-y-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <div>
              <Label htmlFor="project-name">Projektname</Label>
              <Input
                id="project-name"
                maxLength={200}
                autoFocus
                placeholder="z.B. Wohnhaus Familie Mueller"
                value={values.name}
                onChange={(event) => onFieldChange("name", event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="project-customer">Kunde</Label>
              <BusinessPartnerCustomerSelect
                value={values.customerId}
                disabled={isSubmitting}
                onChange={(partner) => {
                  onFieldChange("customerId", partner.id);
                  onFieldChange("customer", partner.displayName || partner.legalName);
                }}
              />
              {values.customer && <p className="mt-1 text-xs text-muted-foreground">Verknüpft: {values.customer}</p>}
            </div>
            <div>
              <Label htmlFor="project-location">Standort</Label>
              <Input
                id="project-location"
                maxLength={1000}
                placeholder="Stadt oder Region"
                value={values.location}
                onChange={(event) =>
                  onFieldChange("location", event.target.value)
                }
              />
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <Label htmlFor="project-budget">Budget (EUR)</Label>
              <Input
                id="project-budget"
                type="number"
                min="0"
                step="0.01"
                placeholder="450000"
                value={values.budget}
                onChange={(event) => onFieldChange("budget", event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="project-start-date">Startdatum</Label>
              <Input
                id="project-start-date"
                type="date"
                value={values.startDate}
                onChange={(event) =>
                  onFieldChange("startDate", event.target.value)
                }
              />
            </div>
            <div>
              <Label htmlFor="project-end-date">Enddatum (geplant)</Label>
              <Input
                id="project-end-date"
                type="date"
                value={values.endDate}
                min={values.startDate || undefined}
                onChange={(event) => onFieldChange("endDate", event.target.value)}
              />
            </div>
          </div>
        </div>

        <div>
          <Label htmlFor="project-description">Projektbeschreibung</Label>
          <Textarea
            id="project-description"
            maxLength={10000}
            placeholder="Detaillierte Beschreibung des Metallbau-Projekts..."
            rows={4}
            value={values.description}
            onChange={(event) =>
              onFieldChange("description", event.target.value)
            }
          />
        </div>

        <div className="flex justify-end space-x-4">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Abbrechen
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Projekt wird angelegt..." : "Projekt anlegen"}
          </Button>
        </div>
        </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}
