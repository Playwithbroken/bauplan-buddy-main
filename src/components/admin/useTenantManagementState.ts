import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/services/supabaseClient";

export interface TenantStats {
  id: string;
  companyName: string;
  subscriptionPlan: "free" | "professional" | "enterprise";
  subscriptionStatus: "active" | "canceled" | "suspended";
  subscriptionExpiresAt: string | null;
  userCount: number;
  projectCount: number;
  storageUsedMb: number;
  maxStorageMb: number;
  createdAt: string;
  lastActivity: string;
  mrr: number;
}

interface TenantRow {
  id: string;
  company_name: string;
  subscription_plan: TenantStats["subscriptionPlan"];
  subscription_status: TenantStats["subscriptionStatus"];
  subscription_expires_at: string | null;
  max_storage_mb: number;
  created_at: string;
  updated_at: string;
}

interface TenantUserRow {
  tenant_id: string;
}

export function useTenantManagementState() {
  const [tenants, setTenants] = useState<TenantStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterPlan, setFilterPlan] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [stats, setStats] = useState({
    totalTenants: 0,
    activeTenants: 0,
    totalMRR: 0,
    totalUsers: 0,
  });

  const loadTenants = async () => {
    setLoading(true);
    try {
      const client = supabase.getClient();

      const { data: tenantsData, error: tenantsError } = await client
        .from("tenants")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      if (tenantsError) throw tenantsError;

      const { data: userCounts } = await client
        .from("users")
        .select("tenant_id")
        .eq("is_active", true);

      const { data: projectCounts } = await client
        .from("projects")
        .select("tenant_id")
        .is("deleted_at", null);

      const tenantStats: TenantStats[] = ((tenantsData || []) as TenantRow[]).map((tenant) => {
        const userCount = (userCounts || []).filter(
          (user: TenantUserRow) => user.tenant_id === tenant.id
        ).length;
        const projectCount = (projectCounts || []).filter(
          (project: TenantUserRow) => project.tenant_id === tenant.id
        ).length;

        const mrr =
          tenant.subscription_plan === "professional"
            ? 29.99
            : tenant.subscription_plan === "enterprise"
              ? 99.99
              : 0;

        return {
          id: tenant.id,
          companyName: tenant.company_name,
          subscriptionPlan: tenant.subscription_plan,
          subscriptionStatus: tenant.subscription_status,
          subscriptionExpiresAt: tenant.subscription_expires_at,
          userCount,
          projectCount,
          storageUsedMb: 0,
          maxStorageMb: tenant.max_storage_mb,
          createdAt: tenant.created_at,
          lastActivity: tenant.updated_at,
          mrr,
        };
      });

      setTenants(tenantStats);
      setStats({
        totalTenants: tenantStats.length,
        activeTenants: tenantStats.filter(
          (tenant) => tenant.subscriptionStatus === "active"
        ).length,
        totalMRR: tenantStats
          .filter((tenant) => tenant.subscriptionStatus === "active")
          .reduce((sum, tenant) => sum + tenant.mrr, 0),
        totalUsers: (userCounts || []).length,
      });
    } catch (error) {
      console.error("Failed to load tenants:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTenants();
  }, []);

  const handleSuspendTenant = async (tenantId: string) => {
    if (!confirm("Diesen Tenant wirklich suspendieren?")) return;
    try {
      const client = supabase.getClient();
      await client
        .from("tenants")
        .update({ subscription_status: "suspended" })
        .eq("id", tenantId);
      loadTenants();
    } catch (error) {
      console.error("Failed to suspend tenant:", error);
    }
  };

  const handleActivateTenant = async (tenantId: string) => {
    try {
      const client = supabase.getClient();
      await client
        .from("tenants")
        .update({ subscription_status: "active" })
        .eq("id", tenantId);
      loadTenants();
    } catch (error) {
      console.error("Failed to activate tenant:", error);
    }
  };

  const filteredTenants = useMemo(
    () =>
      tenants.filter((tenant) => {
        const matchesSearch = tenant.companyName
          ?.toLowerCase()
          .includes(searchTerm.toLowerCase());
        const matchesPlan =
          filterPlan === "all" || tenant.subscriptionPlan === filterPlan;
        const matchesStatus =
          filterStatus === "all" || tenant.subscriptionStatus === filterStatus;
        return matchesSearch && matchesPlan && matchesStatus;
      }),
    [filterPlan, filterStatus, searchTerm, tenants]
  );

  return {
    tenants,
    loading,
    searchTerm,
    setSearchTerm,
    filterPlan,
    setFilterPlan,
    filterStatus,
    setFilterStatus,
    stats,
    filteredTenants,
    handleSuspendTenant,
    handleActivateTenant,
  };
}
