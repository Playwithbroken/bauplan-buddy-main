import {
  PROCUREMENT_RUNTIME_MODE_KEY,
  readProcurementRuntimeMode,
  resolveProcurementRuntimeMode,
  saveProcurementRuntimeMode,
} from "@/domain/procurementRuntime";

describe("procurement runtime mode", () => {
  it("defaults unknown and unavailable preferences to local", () => {
    expect(readProcurementRuntimeMode({ getItem: () => "server-write" })).toBe("server-write");
    expect(readProcurementRuntimeMode({ getItem: () => "server-broken" })).toBe("local");
    expect(readProcurementRuntimeMode({ getItem: () => { throw new Error("blocked"); } })).toBe("local");
  });

  it("uses the server preference only while central rollout is active", () => {
    expect(resolveProcurementRuntimeMode("server-readonly", true)).toBe("server-readonly");
    expect(resolveProcurementRuntimeMode("server-readonly", true, true)).toBe("server-write");
    expect(resolveProcurementRuntimeMode("server-write", true, false)).toBe("server-readonly");
    expect(resolveProcurementRuntimeMode("server-readonly", false)).toBe("local");
    expect(resolveProcurementRuntimeMode("local", true)).toBe("local");
  });

  it("never persists a transient unavailable state", () => {
    const setItem = jest.fn();
    saveProcurementRuntimeMode({ setItem }, "server-unavailable");
    expect(setItem).not.toHaveBeenCalled();
  });

  it("persists only the closed runtime mode value", () => {
    const setItem = jest.fn();
    saveProcurementRuntimeMode({ setItem }, "server-readonly");
    expect(setItem).toHaveBeenCalledWith(PROCUREMENT_RUNTIME_MODE_KEY, "server-readonly");
  });
});
