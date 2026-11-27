import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

export function useUnauthorizedPageState() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const goBack = () => {
    navigate(-1);
  };

  const logoutAndReturnToLogin = () => {
    logout();
    navigate("/login");
  };

  return {
    user,
    goBack,
    logoutAndReturnToLogin,
  };
}
