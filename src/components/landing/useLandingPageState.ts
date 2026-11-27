import { useState } from "react";
import { useNavigate } from "react-router-dom";

export function useLandingPageState() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");

  const handleGetStarted = () => {
    navigate(`/register?email=${encodeURIComponent(email)}`);
  };

  const goToLogin = () => {
    navigate("/login");
  };

  const goToRegister = () => {
    navigate("/register");
  };

  return {
    email,
    setEmail,
    handleGetStarted,
    goToLogin,
    goToRegister,
  };
}
