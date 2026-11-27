import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export function useResetPasswordState() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);

  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    if (!isSupabaseConfigured) { setTokenValid(false); return; }
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      const passwordFlowActive = sessionStorage.getItem('bauplan_password_recovery_active') === 'true' || sessionStorage.getItem('bauplan_team_invite_active') === 'true';
      if (active) setTokenValid(passwordFlowActive && !sessionError && Boolean(data.session));
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && event === 'PASSWORD_RECOVERY') {
        sessionStorage.setItem('bauplan_password_recovery_active', 'true');
        setTokenValid(Boolean(session));
      }
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const submitResetPassword = async (password: string) => {
    setIsLoading(true);
    setError(null);

    try {
      if (!isSupabaseConfigured || !tokenValid) throw new Error('Der Wiederherstellungslink ist ungültig oder abgelaufen.');
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;

      sessionStorage.removeItem('bauplan_password_recovery_active');
      sessionStorage.removeItem('bauplan_team_invite_active');
      await supabase.auth.signOut();
      setSuccess(true);

      setTimeout(() => {
        navigate("/login");
      }, 3000);
    } catch (err) {
      console.error("Password reset error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Fehler beim Zurücksetzen des Passworts",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return {
    isLoading,
    error,
    success,
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    tokenValid,
    navigate,
    submitResetPassword,
  };
}
