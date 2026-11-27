import {
  commitLocalStorageTransaction,
  LocalStorageTransactionError,
} from "@/domain/localStorageTransaction";

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: jest.fn((key: string) => values.get(key) ?? null),
    setItem: jest.fn((key: string, value: string) => {
      values.set(key, value);
    }),
    removeItem: jest.fn((key: string) => {
      values.delete(key);
    }),
  };
}

describe("local storage transaction", () => {
  it("commits all writes as one operation", () => {
    const storage = createStorage({ workspace: "old" });

    commitLocalStorageTransaction(storage, ["workspace", "audit"], () => {
      storage.setItem("workspace", "new");
      storage.setItem("audit", "entries");
    });

    expect(Object.fromEntries(storage.values)).toEqual({
      workspace: "new",
      audit: "entries",
    });
  });

  it("restores existing and previously missing keys after a write failure", () => {
    const storage = createStorage({ workspace: "old" });

    expect(() =>
      commitLocalStorageTransaction(
        storage,
        ["workspace", "audit", "workspace"],
        () => {
          storage.setItem("workspace", "new");
          storage.setItem("audit", "entries");
          throw new Error("quota");
        },
      ),
    ).toThrow(
      expect.objectContaining<Partial<LocalStorageTransactionError>>({
        phase: "write",
      }),
    );
    expect(Object.fromEntries(storage.values)).toEqual({ workspace: "old" });
  });

  it("reports a failed rollback as a critical separate phase", () => {
    const storage = createStorage({ workspace: "old" });
    let writes = 0;
    storage.setItem.mockImplementation((key: string, value: string) => {
      writes += 1;
      if (writes === 2) throw new Error("rollback blocked");
      storage.values.set(key, value);
    });

    expect(() =>
      commitLocalStorageTransaction(storage, ["workspace"], () => {
        storage.setItem("workspace", "new");
        throw new Error("operation failed");
      }),
    ).toThrow(
      expect.objectContaining<Partial<LocalStorageTransactionError>>({
        phase: "rollback",
      }),
    );
  });
});
