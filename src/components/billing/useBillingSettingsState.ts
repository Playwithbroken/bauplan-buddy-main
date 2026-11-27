import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { stripeService } from "@/services/stripeService";
import { supabase } from "@/lib/supabase";
import { Building2, Crown, Sparkles } from "lucide-react";

interface PaymentRecord {
  id: string;
  amount_cents: number;
  currency: string;
  status: string;
  created_at: string;
  invoice_url?: string;
  description?: string;
}

interface SubscriptionInfo {
  plan: "free" | "professional" | "enterprise";
  status: "active" | "trialing" | "past_due" | "canceled" | "suspended";
  expiresAt: string | null;
  trialEndsAt: string | null;
}

const PLAN_DETAILS = {
  free: {
    name: "Starter",
    price: "0â‚¬",
    icon: Building2,
    color: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
    features: ["1 Benutzer", "10 Projekte", "100 MB Speicher", "Email Support"],
  },
  professional: {
    name: "Professional",
    price: "29,99â‚¬",
    icon: Sparkles,
    color: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    features: [
      "10 Benutzer",
      "100 Projekte",
      "1 GB Speicher",
      "Priority Support",
      "Custom Branding",
    ],
  },
  enterprise: {
    name: "Enterprise",
    price: "99,99â‚¬",
    icon: Crown,
    color:
      "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
    features: [
      "Unlimited Benutzer",
      "Unlimited Projekte",
      "10 GB Speicher",
      "24/7 Support",
      "SLA 99.9%",
    ],
  },
};

export function useBillingSettingsState() {
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo>({
    plan: "free",
    status: "active",
    expiresAt: null,
    trialEndsAt: null,
  });
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [showCancelDialog, setShowCancelDialog] = useState(false);

  useEffect(() => {
    if (searchParams.get("success") === "true") {
      toast({
        title: "Zahlung erfolgreich!",
        description: "Ihr Abo wurde erfolgreich aktiviert.",
      });
    } else if (searchParams.get("canceled") === "true") {
      toast({
        title: "Zahlung abgebrochen",
        description: "Sie können jederzeit erneut ein Abo abschließen.",
        variant: "destructive",
      });
    }
  }, [searchParams, toast]);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);

        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        const { data: tenantUser } = await supabase
          .from("tenant_users")
          .select("tenant_id")
          .eq("user_id", user.id)
          .single();

        if (tenantUser?.tenant_id) {
          setTenantId(tenantUser.tenant_id);

          const subscriptionData = await stripeService.getSubscriptionStatus(
            tenantUser.tenant_id,
          );
          if (subscriptionData) {
            setSubscription({
              plan: subscriptionData.plan as SubscriptionInfo["plan"],
              status: subscriptionData.status as SubscriptionInfo["status"],
              expiresAt: subscriptionData.expiresAt,
              trialEndsAt: subscriptionData.trialEndsAt,
            });
          }

          const paymentData = await stripeService.getPaymentHistory(
            tenantUser.tenant_id,
          );
          setPayments(paymentData);
        }
      } catch (error) {
        console.error("Error loading billing data:", error);
        toast({
          title: "Fehler",
          description: "Abrechnungsdaten konnten nicht geladen werden.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [toast]);

  const handleUpgrade = async (plan: "professional" | "enterprise") => {
    if (!tenantId) {
      toast({
        title: "Fehler",
        description: "Tenant nicht gefunden.",
        variant: "destructive",
      });
      return;
    }

    setActionLoading(`upgrade-${plan}`);
    try {
      await stripeService.redirectToCheckout({ tenantId, plan });
    } catch (error) {
      console.error("Upgrade error:", error);
      toast({
        title: "Fehler",
        description: "Upgrade konnte nicht gestartet werden.",
        variant: "destructive",
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleManageBilling = async () => {
    if (!tenantId) return;

    setActionLoading("portal");
    try {
      await stripeService.openCustomerPortal(tenantId);
    } catch (error) {
      console.error("Portal error:", error);
      toast({
        title: "Fehler",
        description: "Billing Portal konnte nicht geöffnet werden.",
        variant: "destructive",
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelSubscription = async () => {
    if (!tenantId) return;

    setActionLoading("cancel");
    try {
      const result = await stripeService.cancelSubscription(tenantId);
      if (!result.success) {
        throw new Error(result.error);
      }

      toast({
        title: "Abo gekündigt",
        description: `Ihr Abo läuft noch bis ${new Date(result.cancelAt!).toLocaleDateString("de-DE")}.`,
      });
      setSubscription((previous) => ({ ...previous, status: "canceled" }));
    } catch (error) {
      console.error("Cancel error:", error);
      toast({
        title: "Fehler",
        description: "Kündigung fehlgeschlagen.",
        variant: "destructive",
      });
    } finally {
      setActionLoading(null);
      setShowCancelDialog(false);
    }
  };

  const currentPlanDetails = useMemo(
    () => PLAN_DETAILS[subscription.plan],
    [subscription.plan],
  );

  return {
    loading,
    actionLoading,
    subscription,
    payments,
    showCancelDialog,
    setShowCancelDialog,
    handleUpgrade,
    handleManageBilling,
    handleCancelSubscription,
    currentPlanDetails,
    planDetails: PLAN_DETAILS,
  };
}

export type { PaymentRecord, SubscriptionInfo };
