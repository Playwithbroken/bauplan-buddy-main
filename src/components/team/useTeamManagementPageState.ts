import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/services/supabaseClient";
import { stripeService } from "@/services/stripeService";
import {
  teamService,
  type TeamMember,
  type UserPermissions,
} from "@/services/TeamService";

type InviteRole = "admin" | "user" | "viewer";

export function useTeamManagementPageState({
  canManageTeam,
}: {
  canManageTeam: boolean;
}) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [isPermissionsDialogOpen, setIsPermissionsDialogOpen] = useState(false);
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: "",
    name: "",
    role: "user" as InviteRole,
  });

  const loadTeamMembers = useCallback(async () => {
    setLoading(true);
    try {
      const nextMembers = await teamService.listMembers();
      setMembers(nextMembers);
    } catch (error) {
      console.error("Failed to load team members:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canManageTeam) {
      setLoading(false);
      return;
    }
    loadTeamMembers();
  }, [canManageTeam, loadTeamMembers]);

  const visibleMembers = useMemo(
    () => members.filter((member) => showInactive || member.isActive),
    [members, showInactive],
  );

  const remainingSeats = Math.max(10 - members.length, 0);
  const usagePercent = (members.length / 10) * 100;

  const openPermissionsDialog = (member: TeamMember) => {
    setSelectedMember(member);
    setIsPermissionsDialogOpen(true);
  };

  const closeInviteDialog = () => {
    setIsInviteDialogOpen(false);
    setInviteForm({ email: "", name: "", role: "user" });
  };

  const updatePermission = (
    category: keyof UserPermissions,
    key: string,
    value: boolean,
  ) => {
    if (!selectedMember) return;

    setSelectedMember({
      ...selectedMember,
      permissions: {
        ...selectedMember.permissions,
        [category]: {
          ...selectedMember.permissions[category],
          [key]: value,
        },
      },
    });
  };

  const savePermissions = async () => {
    if (!selectedMember) return;

    try {
      await teamService.updateMember(selectedMember.id, {
        permissions: selectedMember.permissions,
      });

      setMembers((currentMembers) =>
        currentMembers.map((member) =>
          member.id === selectedMember.id
            ? { ...member, permissions: selectedMember.permissions }
            : member,
        ),
      );

      setIsPermissionsDialogOpen(false);
      alert("Berechtigungen erfolgreich aktualisiert!");
    } catch (error) {
      console.error("Failed to save permissions:", error);
      alert("Fehler beim Speichern der Berechtigungen");
    }
  };

  const sendWelcomeEmail = async (email: string) => {
    console.log(`Sending welcome email to ${email}`);
  };

  const inviteTeamMember = async () => {
    if (!inviteForm.email || !inviteForm.name) {
      alert("Bitte füllen Sie alle Felder aus");
      return;
    }

    try {
      const success = await teamService.inviteMember(
        inviteForm.email,
        inviteForm.name,
        inviteForm.role,
      );

      if (!success) return;

      await sendWelcomeEmail(inviteForm.email);
      await loadTeamMembers();
      closeInviteDialog();
      localStorage.setItem("bauplan_team_invited", "true");
      alert(`Einladung an ${inviteForm.email} wurde versendet!`);
    } catch (error) {
      console.error("Failed to invite team member:", error);
      alert(
        "Fehler beim Einladen des Mitarbeiters: " + (error as Error).message,
      );
    }
  };

  const removeTeamMember = async (memberId: string) => {
    if (!confirm("Möchten Sie diesen Mitarbeiter wirklich deaktivieren?")) {
      return;
    }

    try {
      await teamService.updateMember(memberId, { isActive: false });
      await loadTeamMembers();
      alert("Mitarbeiter wurde deaktiviert. Login ist nicht mehr möglich.");
    } catch (error) {
      console.error("Failed to remove team member:", error);
      alert("Fehler beim Deaktivieren des Mitarbeiters");
    }
  };

  const reactivateTeamMember = async (memberId: string) => {
    if (!confirm("Möchten Sie diesen Mitarbeiter wieder aktivieren?")) return;

    try {
      await teamService.updateMember(memberId, { isActive: true });
      await loadTeamMembers();
      alert("Mitarbeiter wurde wieder aktiviert.");
    } catch (error) {
      console.error("Failed to reactivate team member:", error);
      alert("Fehler beim Reaktivieren des Mitarbeiters");
    }
  };

  const deleteTeamMember = async (memberId: string) => {
    if (
      !confirm(
        "ACHTUNG: Möchten Sie diesen Mitarbeiter PERMANENT löschen?\n\nDies kann nicht rückgängig gemacht werden!",
      )
    ) {
      return;
    }

    try {
      await teamService.deleteMember(memberId);
      await loadTeamMembers();
      alert("Mitarbeiter wurde permanent gelöscht.");
    } catch (error) {
      console.error("Failed to delete team member:", error);
      alert("Fehler beim Löschen des Mitarbeiters");
    }
  };

  const openSubscriptionPortal = async () => {
    try {
      const tenant = supabase.getCurrentTenant();
      if (!tenant) {
        alert("Tenant nicht gefunden");
        return;
      }

      const { url, error } = await stripeService.createPortalSession({
        tenantId: tenant.id,
        returnUrl: `${window.location.origin}/teams`,
      });

      if (error || !url) {
        alert("Fehler beim Öffnen des Abo-Portals");
        return;
      }

      window.location.href = url;
    } catch (error) {
      console.error("Portal error:", error);
      alert("Fehler beim Öffnen des Abo-Portals");
    }
  };

  return {
    members,
    visibleMembers,
    loading,
    selectedMember,
    isPermissionsDialogOpen,
    setIsPermissionsDialogOpen,
    isInviteDialogOpen,
    setIsInviteDialogOpen,
    showInactive,
    setShowInactive,
    inviteForm,
    setInviteForm,
    remainingSeats,
    usagePercent,
    openPermissionsDialog,
    closeInviteDialog,
    updatePermission,
    savePermissions,
    inviteTeamMember,
    removeTeamMember,
    reactivateTeamMember,
    deleteTeamMember,
    openSubscriptionPortal,
  };
}
