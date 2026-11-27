import {
  readQuotePipelineRolloutMode,
  type QuotePipelineRolloutMode,
} from "@/domain/quotePipelineShadow";

export interface QuotePipelineRolloutDecision {
  configuredMode: QuotePipelineRolloutMode;
  effectiveMode: QuotePipelineRolloutMode;
  serverRequested: boolean;
  pilotAllowed: boolean;
}

const validPilotId = (value: string) =>
  value.length > 0 &&
  value.length <= 128 &&
  !/\s/.test(value) &&
  /^[A-Za-z0-9@._:+-]+$/.test(value);

export function parseQuotePipelinePilotIds(
  value: string | null | undefined,
): string[] {
  if (!value) return [];
  return Array.from(
    new Set(
      value
        .split(",")
        .map((entry) => entry.trim())
        .filter(validPilotId),
    ),
  ).slice(0, 100);
}

export function decideQuotePipelineRollout(
  configuredValue: string | null | undefined,
  pilotValue: string | null | undefined,
  userId: string | null | undefined,
): QuotePipelineRolloutDecision {
  const configuredMode = readQuotePipelineRolloutMode(configuredValue);
  if (configuredMode !== "server") {
    return {
      configuredMode,
      effectiveMode: configuredMode,
      serverRequested: false,
      pilotAllowed: false,
    };
  }

  const pilotAllowed = Boolean(
    userId && parseQuotePipelinePilotIds(pilotValue).includes(userId),
  );
  return {
    configuredMode,
    effectiveMode: pilotAllowed ? "server" : "local",
    serverRequested: true,
    pilotAllowed,
  };
}
