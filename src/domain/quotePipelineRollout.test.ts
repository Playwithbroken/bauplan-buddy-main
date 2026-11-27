import {
  decideQuotePipelineRollout,
  parseQuotePipelinePilotIds,
} from "@/domain/quotePipelineRollout";

describe("quote pipeline pilot rollout", () => {
  it("normalizes, validates and deduplicates explicit pilot IDs", () => {
    expect(
      parseQuotePipelinePilotIds(
        " user-1,offline-admin@bauplan.de,user-1,invalid id,%",
      ),
    ).toEqual(["user-1", "offline-admin@bauplan.de"]);
  });

  it("keeps server mode fail-closed without a matching pilot ID", () => {
    expect(
      decideQuotePipelineRollout("server", "user-1,user-2", "user-3"),
    ).toEqual({
      configuredMode: "server",
      effectiveMode: "local",
      serverRequested: true,
      pilotAllowed: false,
    });
    expect(decideQuotePipelineRollout("server", undefined, "user-1"))
      .toEqual({
        configuredMode: "server",
        effectiveMode: "local",
        serverRequested: true,
        pilotAllowed: false,
      });
  });

  it("enables server mode only for the exact authenticated pilot", () => {
    expect(
      decideQuotePipelineRollout(
        "server",
        "user-1,user-10",
        "user-1",
      ),
    ).toEqual({
      configuredMode: "server",
      effectiveMode: "server",
      serverRequested: true,
      pilotAllowed: true,
    });
    expect(
      decideQuotePipelineRollout("server", "user-10", "user-1").pilotAllowed,
    ).toBe(false);
  });

  it("does not apply the pilot gate to local or shadow mode", () => {
    expect(decideQuotePipelineRollout("shadow", undefined, undefined))
      .toEqual({
        configuredMode: "shadow",
        effectiveMode: "shadow",
        serverRequested: false,
        pilotAllowed: false,
      });
    expect(decideQuotePipelineRollout("unknown", "user-1", "user-1"))
      .toEqual({
        configuredMode: "local",
        effectiveMode: "local",
        serverRequested: false,
        pilotAllowed: false,
      });
  });
});
