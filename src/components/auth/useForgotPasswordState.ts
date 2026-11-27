import { useState } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export function useForgotPasswordState() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const submitForgotPassword = async (email: string) => {
    setIsLoading(true);
    setError(null);
    setSuccess(false);

    try {
      if (isSupabaseConfigured) {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          email,
          {
            redirectTo: `${window.location.origin}${window.location.pathname}`,
          }
        );

        if (resetError) throw resetError;
      } else throw new Error('Die zentrale Passwort-Wiederherstellung ist nicht konfiguriert.');

      setSuccess(true);
    } catch (err) {
      console.error("Password reset error:", err);
      setError(
        err instanceof Error ? err.message : "Fehler beim Senden der E-Mail"
      );
    } finally {
      setIsLoading(false);
    }
  };

  return {
    isLoading,
    error,
    success,
    submitForgotPassword,
  };
}
