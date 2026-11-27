import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export function useRegisterPageState() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const { register: registerUser } = useAuth();
  const navigate = useNavigate();

  const submitRegistration = async (companyName: string, name: string, email: string, password: string) => {
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await registerUser(
        email,
        password,
        companyName,
        name.split(" ")[0],
        name.split(" ").slice(1).join(" ") || undefined
      );

      localStorage.removeItem("bauplan_onboarding_completed");
      localStorage.removeItem("bauplan_buddy_has_visited");
      localStorage.setItem("bauplan_onboarding_user_name", name);
      localStorage.setItem("bauplan_onboarding_user_email", email);

      if (result.requiresEmailConfirmation) {
        setSuccess('Die Firma wurde angelegt. Bitte bestätigen Sie jetzt die E-Mail und melden Sie sich danach an.');
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      console.error("RegisterPage: Registration error:", err);
      setError(err instanceof Error ? err.message : "Die Registrierung ist fehlgeschlagen.");
    } finally {
      setIsLoading(false);
    }
  };

  return {
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    isLoading,
    error,
    success,
    submitRegistration,
  };
}
