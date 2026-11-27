import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/services/supabaseClient";

export function useCloudAuthCallbackState() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<"loading" | "success" | "error">(
    "loading"
  );
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const processCallback = async () => {
      try {
        const code = searchParams.get("code");
        const stateParam = searchParams.get("state");
        const error = searchParams.get("error");

        if (error) {
          throw new Error(`Provider returned an error: ${error}`);
        }

        if (!code || !stateParam) {
          throw new Error(
            "Invalid callback parameters. Es fehlen Code oder Token."
          );
        }

        const savedState = localStorage.getItem("cloud_auth_state");
        if (!savedState || savedState !== stateParam) {
          throw new Error("Security validation failed: State mismatch");
        }

        const stateData = JSON.parse(atob(stateParam));
        const provider = stateData.provider;

        const client = supabase.getClient();
        if (client) {
          const {
            data: { user },
          } = await client.auth.getUser();
          if (user) {
            await client.from("user_settings").upsert({
              user_id: user.id,
              [`${provider}_connected`]: true,
            });

            localStorage.setItem(`cloud_token_${provider}`, "mock_access_token");
            setStatus("success");
          } else {
            localStorage.setItem(
              `cloud_token_${provider}`,
              "mock_access_token_offline"
            );
            setStatus("success");
          }
        } else {
          localStorage.setItem(
            `cloud_token_${provider}`,
            "mock_access_token_offline"
          );
          setStatus("success");
        }

        localStorage.removeItem("cloud_auth_state");
      } catch (err: unknown) {
        console.error("OAuth callback failed:", err);
        setErrorMessage(
          err instanceof Error ? err.message : "Authentication failed"
        );
        setStatus("error");
      }
    };

    processCallback();
  }, [searchParams]);

  return {
    navigate,
    status,
    errorMessage,
  };
}
