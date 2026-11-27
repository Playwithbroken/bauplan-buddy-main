import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  TenderTabularColumnKey,
  TenderTabularProfile,
} from "@/domain/tenderTabularProfiles";

type ProfileDraft = Record<"name" | "customer" | TenderTabularColumnKey, string>;

interface TenderTabularProfileManagerProps {
  profiles: TenderTabularProfile[];
  onSave: (
    existingId: string | null,
    input: {
      name: string;
      customer?: string;
      headerAliases: Partial<Record<TenderTabularColumnKey, string[]>>;
    },
  ) => void;
  onDelete: (id: string) => void;
}

const columnFields: Array<{
  key: TenderTabularColumnKey;
  label: string;
  placeholder: string;
}> = [
  { key: "ordinal", label: "OZ / Positionsnummer", placeholder: "z. B. Pos-Code" },
  { key: "title", label: "Kurztext", placeholder: "z. B. Leistung kompakt" },
  { key: "description", label: "Langtext", placeholder: "z. B. Technischer Text" },
  { key: "quantity", label: "Menge", placeholder: "z. B. Vordersatz" },
  { key: "unit", label: "Einheit", placeholder: "z. B. Abrechnungseinheit" },
  { key: "unitPrice", label: "Einheitspreis", placeholder: "z. B. Bieter-EP" },
  { key: "totalPrice", label: "Gesamtbetrag", placeholder: "z. B. Bieter-GB" },
  { key: "type", label: "Positionsart", placeholder: "z. B. Kennzeichen" },
];

function emptyDraft(): ProfileDraft {
  return {
    name: "",
    customer: "",
    ordinal: "",
    title: "",
    description: "",
    quantity: "",
    unit: "",
    unitPrice: "",
    totalPrice: "",
    type: "",
  };
}

function draftFromProfile(profile: TenderTabularProfile): ProfileDraft {
  return {
    name: profile.name,
    customer: profile.customer ?? "",
    ordinal: profile.headerAliases.ordinal.join(", "),
    title: profile.headerAliases.title.join(", "),
    description: profile.headerAliases.description.join(", "),
    quantity: profile.headerAliases.quantity.join(", "),
    unit: profile.headerAliases.unit.join(", "),
    unitPrice: profile.headerAliases.unitPrice.join(", "),
    totalPrice: profile.headerAliases.totalPrice.join(", "),
    type: profile.headerAliases.type.join(", "),
  };
}

function splitAliases(value: string) {
  return value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function TenderTabularProfileManager({
  profiles,
  onSave,
  onDelete,
}: TenderTabularProfileManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const isValid = Boolean(
    draft?.name.trim() &&
      draft.ordinal.trim() &&
      (draft.title.trim() || draft.quantity.trim()),
  );

  const stopEditing = () => {
    setEditingId(null);
    setDraft(null);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">Eigene Tabellenprofile</CardTitle>
            <p className="text-sm text-muted-foreground">
              Unbekannte CSV- oder Excel-Kopfzeilen einmal zuordnen und wiederverwenden.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setEditingId("new");
              setDraft(emptyDraft());
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Profil anlegen
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {draft ? (
          <form
            className="space-y-3 rounded-md border p-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!isValid) return;
              onSave(editingId === "new" ? null : editingId, {
                name: draft.name,
                customer: draft.customer || undefined,
                headerAliases: Object.fromEntries(
                  columnFields.map(({ key }) => [key, splitAliases(draft[key])]),
                ),
              });
              stopEditing();
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") stopEditing();
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs text-muted-foreground">
                Profilname
                <Input
                  autoFocus
                  aria-label="Name des Tabellenprofils"
                  value={draft.name}
                  placeholder="z. B. GU Nord Export 2026"
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Auftraggeber
                <Input
                  aria-label="Auftraggeber des Tabellenprofils"
                  value={draft.customer}
                  placeholder="Optional"
                  onChange={(event) =>
                    setDraft({ ...draft, customer: event.target.value })
                  }
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {columnFields.map(({ key, label, placeholder }) => (
                <label key={key} className="grid gap-1 text-xs text-muted-foreground">
                  {label}
                  <Input
                    aria-label={`${label} im Tabellenprofil`}
                    value={draft[key]}
                    placeholder={placeholder}
                    onChange={(event) =>
                      setDraft({ ...draft, [key]: event.target.value })
                    }
                  />
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Mehrere Bezeichnungen durch Komma trennen. OZ sowie Kurztext oder Menge sind Pflicht.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                title="Bearbeitung abbrechen"
                aria-label="Tabellenprofil-Bearbeitung abbrechen"
                onClick={stopEditing}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                type="submit"
                size="icon"
                title="Tabellenprofil speichern"
                aria-label="Tabellenprofil speichern"
                disabled={!isValid}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </form>
        ) : null}

        {!profiles.length && !draft ? (
          <p className="text-sm text-muted-foreground">
            Noch keine eigenen Tabellenprofile gespeichert.
          </p>
        ) : (
          <div className="divide-y rounded-md border">
            {profiles.map((profile) => (
              <div
                key={profile.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium">{profile.name}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {profile.customer || "Ohne Auftraggeber"} · OZ: {profile.headerAliases.ordinal.join(", ")}
                  </p>
                </div>
                <div className="flex shrink-0 justify-end gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Profil bearbeiten"
                    aria-label={`Tabellenprofil ${profile.name} bearbeiten`}
                    onClick={() => {
                      setEditingId(profile.id);
                      setDraft(draftFromProfile(profile));
                    }}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title="Profil löschen"
                    aria-label={`Tabellenprofil ${profile.name} löschen`}
                    onClick={() => {
                      if (window.confirm(`Tabellenprofil „${profile.name}“ löschen?`)) {
                        onDelete(profile.id);
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default TenderTabularProfileManager;
