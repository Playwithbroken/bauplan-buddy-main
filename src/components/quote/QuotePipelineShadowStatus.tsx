import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Cloud, RefreshCw, ShieldCheck } from "lucide-react";
import {
  compareQuotePipelineShadow,
  readQuotePipelineRolloutMode,
} from "@/domain/quotePipelineShadow";
import type {
  QuotePipelineMigrationMapping,
  QuotePipelineSettings,
  WorkspaceItem,
} from "@/domain/workspace";
import {
  quotePipelineApi,
  type QuotePipelineRecord,
  type QuotePipelineSettingsRecord,
} from "@/services/api/quotes.api";
import { getEnvVar } from "@/utils/env";

type Props = {
  quotes: WorkspaceItem[];
  settings: QuotePipelineSettings;
  mappings: QuotePipelineMigrationMapping[];
};

export default function QuotePipelineShadowStatus({
  quotes,
  settings,
  mappings,
}: Props) {
  const mode = readQuotePipelineRolloutMode(
    getEnvVar("VITE_QUOTE_PIPELINE_ROLLOUT_MODE"),
  );
  const [remoteQuotes, setRemoteQuotes] =
    useState<QuotePipelineRecord[] | null>(null);
  const [remoteSettings, setRemoteSettings] =
    useState<QuotePipelineSettingsRecord | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (mode !== "shadow") return;
    let active = true;
    setError(false);
    void Promise.all([
      quotePipelineApi.getOverview({ timeout: 8_000, retries: 0 }),
      quotePipelineApi.getSettings({ timeout: 8_000, retries: 0 }),
    ])
      .then(([nextQuotes, nextSettings]) => {
        if (!active) return;
        setRemoteQuotes(nextQuotes);
        setRemoteSettings(nextSettings);
      })
      .catch((loadError) => {
        console.warn("Quote pipeline shadow comparison unavailable", loadError);
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const result = useMemo(
    () =>
      remoteQuotes && remoteSettings
        ? compareQuotePipelineShadow(
            quotes,
            settings,
            mappings,
            remoteQuotes,
            remoteSettings,
          )
        : null,
    [mappings, quotes, remoteQuotes, remoteSettings, settings],
  );

  if (mode !== "shadow") return null;

  if (error) {
    return (
      <div className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-medium">Server-Abgleich nicht erreichbar</p>
          <p>
            Die lokale Pipeline bleibt vollständig aktiv. Es wurden keine
            Serverdaten geschrieben.
          </p>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex items-center gap-2 rounded-md border p-4 text-sm">
        <RefreshCw className="h-4 w-4 animate-spin" />
        Pipeline wird schreibgeschützt mit dem Server abgeglichen…
      </div>
    );
  }

  const fullyAligned =
    result.differentQuotes === 0 &&
    result.missingServerQuotes === 0 &&
    result.unmappedLocalQuotes === 0 &&
    result.serverOnlyQuotes === 0 &&
    result.settingsMatch;

  return (
    <div
      className={
        fullyAligned
          ? "flex gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950"
          : "flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
      }
    >
      {fullyAligned ? (
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <Cloud className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <div>
        <p className="font-medium">
          Server-Schattenmodus: {result.matchedQuotes} von{" "}
          {result.localQuotes} Angeboten stimmen überein
        </p>
        <p>
          {result.differentQuotes} abweichend,{" "}
          {result.missingServerQuotes + result.unmappedLocalQuotes} nicht
          zugeordnet, {result.serverOnlyQuotes} nur auf dem Server.
          Kapazitätseinstellungen{" "}
          {result.settingsMatch ? "stimmen überein" : "weichen ab"}.
        </p>
        <p className="mt-1 text-xs">
          Der Vergleich ist rein lesend; Änderungen bleiben weiterhin lokal.
        </p>
      </div>
    </div>
  );
}
