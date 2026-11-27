import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  allOperationsPermissions,
  operationsPermissionLabels,
  type OperationsPermission,
  type WorkspaceRoleProfile,
} from "@/domain/operations";

type Props = {
  profiles: WorkspaceRoleProfile[];
  currentUserRole: "Admin" | "Projektleitung" | "Team";
  onTogglePermission: (
    profileId: WorkspaceRoleProfile["id"],
    permission: OperationsPermission,
    enabled: boolean,
  ) => boolean;
};

export default function AccessControlBoard({
  profiles,
  currentUserRole,
  onTogglePermission,
}: Props) {
  const editable = currentUserRole === "Admin";
  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-muted-foreground" />
          <h1 className="text-2xl font-semibold">Rollen und Berechtigungen</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Sichtbarkeit, Freigaben und operative Aktionen für die lokalen Profile steuern.
        </p>
      </div>
      {!editable ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Nur die lokale Administration darf Rollenprofile verändern.
        </p>
      ) : null}
      <section className="grid gap-4 xl:grid-cols-3">
        {profiles.map((profile) => (
          <Card key={profile.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{profile.name}</CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {profile.description}
                  </p>
                </div>
                <Badge variant="outline">{profile.permissions.length} Rechte</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {allOperationsPermissions.map((permission) => {
                const checked = profile.permissions.includes(permission);
                const managementLock =
                  profile.id === "management" && permission === "access.manage";
                return (
                  <label
                    key={permission}
                    className="flex items-start gap-3 rounded-md border p-3 text-sm"
                  >
                    <input
                      className="mt-0.5 h-4 w-4"
                      type="checkbox"
                      checked={checked}
                      disabled={!editable || managementLock}
                      onChange={(event) =>
                        onTogglePermission(
                          profile.id,
                          permission,
                          event.target.checked,
                        )
                      }
                    />
                    <span>{operationsPermissionLabels[permission]}</span>
                  </label>
                );
              })}
            </CardContent>
          </Card>
        ))}
      </section>
      <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
        Diese Profile schützen den lokalen Produktpfad. Im gemeinsamen Webbetrieb müssen dieselben Rechte zusätzlich bei jeder API-Anfrage serverseitig geprüft werden.
      </p>
    </div>
  );
}
