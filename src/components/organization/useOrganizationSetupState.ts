import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useOrganization } from "@/contexts/OrganizationContext";

const toSlug = (value: string) => value.toLowerCase().replace(/[^a-z0-9-]/g, "-");

export function useOrganizationSetupState() {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [loading, setLoading] = useState(false);
  const { createOrganization } = useOrganization();
  const navigate = useNavigate();

  const updateName = (value: string) => {
    setName(value);
    setSlug(toSlug(value));
  };

  const updateSlug = (value: string) => {
    setSlug(value);
  };

  const submitOrganization = async () => {
    setLoading(true);
    const result = await createOrganization(name, slug);
    setLoading(false);
    if (result.success) {
      navigate("/dashboard");
    }
  };

  return {
    name,
    slug,
    loading,
    updateName,
    updateSlug,
    submitOrganization,
  };
}
