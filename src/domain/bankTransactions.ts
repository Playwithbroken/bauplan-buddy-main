export type BankTransaction = {
  id: string;
  date: string;
  name: string;
  purpose: string;
  amount: number;
  currency: "EUR";
  fingerprint?: string;
  matchedInvoiceId?: string;
  matchedBy?: "auto" | "manual";
  matchRule?: "invoice_reference" | "customer_and_amount";
  importedAt: string;
};

export type BankImportFormat = "csv" | "camt.053";

export type BankImportResult = {
  format: BankImportFormat;
  transactions: BankTransaction[];
  warnings: string[];
};

export type BankTransactionMergeResult = {
  transactions: BankTransaction[];
  importedCount: number;
  duplicateCount: number;
  truncatedCount: number;
};

export type BankTransactionIntegrityResult = {
  transactions: BankTransaction[];
  valid: boolean;
  invalidEntries: number;
  issue?: "invalid_structure" | "invalid_entry" | "duplicate" | "limit";
};

export const MAX_BANK_IMPORT_CHARACTERS = 5 * 1024 * 1024;
export const MAX_STORED_BANK_TRANSACTIONS = 500;

function stableJsonStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(stableJsonStringify).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJsonStringify(record[key])}`)
    .join(",")}}`;
}

function calculateFingerprintHash(value: unknown) {
  const input = stableJsonStringify(value);
  let hash = 0x811c9dc5;

  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function buildBankTransactionFingerprint(transaction: {
  date: string;
  name: string;
  purpose: string;
  amount: number;
}) {
  return calculateFingerprintHash({
    date: transaction.date.trim(),
    name: transaction.name
      .trim()
      .replace(/\s+/g, " ")
      .toLocaleLowerCase("de-DE"),
    purpose: transaction.purpose
      .trim()
      .replace(/\s+/g, " ")
      .toLocaleLowerCase("de-DE"),
    amount: Math.round(transaction.amount * 100) / 100,
  });
}

export function normalizeBankTransaction(value: unknown): BankTransaction | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<BankTransaction>;

  if (
    typeof source.id !== "string" ||
    !source.id ||
    typeof source.date !== "string" ||
    typeof source.name !== "string" ||
    typeof source.purpose !== "string" ||
    typeof source.amount !== "number" ||
    !Number.isFinite(source.amount) ||
    (source.currency !== undefined && source.currency !== "EUR")
  ) {
    return null;
  }

  const fingerprint = buildBankTransactionFingerprint({
    date: source.date,
    name: source.name,
    purpose: source.purpose,
    amount: source.amount,
  });

  return {
    id: source.id,
    date: source.date,
    name: source.name,
    purpose: source.purpose,
    amount: Math.round(source.amount * 100) / 100,
    currency: "EUR",
    fingerprint,
    matchedInvoiceId:
      typeof source.matchedInvoiceId === "string"
        ? source.matchedInvoiceId
        : undefined,
    matchedBy:
      typeof source.matchedInvoiceId === "string"
        ? source.matchedBy === "manual"
          ? "manual"
          : "auto"
        : undefined,
    matchRule:
      typeof source.matchedInvoiceId === "string" &&
      source.matchedBy !== "manual" &&
      (source.matchRule === "invoice_reference" ||
        source.matchRule === "customer_and_amount")
        ? source.matchRule
        : undefined,
    importedAt:
      typeof source.importedAt === "string"
        ? source.importedAt
        : new Date().toISOString(),
  };
}

export function inspectBankTransactions(
  value: unknown,
): BankTransactionIntegrityResult {
  if (!Array.isArray(value)) {
    return {
      transactions: [],
      valid: false,
      invalidEntries: 1,
      issue: "invalid_structure",
    };
  }
  if (value.length > MAX_STORED_BANK_TRANSACTIONS) {
    return {
      transactions: [],
      valid: false,
      invalidEntries: value.length - MAX_STORED_BANK_TRANSACTIONS,
      issue: "limit",
    };
  }

  const normalized = value.map(normalizeBankTransaction);
  const invalidEntries = normalized.filter((transaction) => !transaction).length;
  if (invalidEntries) {
    return {
      transactions: [],
      valid: false,
      invalidEntries,
      issue: "invalid_entry",
    };
  }

  const transactions = normalized as BankTransaction[];
  const fingerprints = new Set<string>();
  for (const transaction of transactions) {
    if (fingerprints.has(transaction.fingerprint!)) {
      return {
        transactions: [],
        valid: false,
        invalidEntries: 1,
        issue: "duplicate",
      };
    }
    fingerprints.add(transaction.fingerprint!);
  }

  return {
    transactions,
    valid: true,
    invalidEntries: 0,
  };
}

function parseBankAmount(value: string) {
  const trimmed = value
    .trim()
    .replace(/\s/g, "")
    .replace(/€|EUR/gi, "")
    .replace(/\+/g, "");
  if (!trimmed) return null;

  const negative =
    trimmed.startsWith("-") ||
    trimmed.endsWith("-") ||
    /^\(.*\)$/.test(trimmed) ||
    /(^|[^\p{L}])S(oll)?$/iu.test(trimmed);
  const compact = trimmed
    .replace(/^-/, "")
    .replace(/-$/, "")
    .replace(/^\(|\)$/g, "")
    .replace(/S(oll)?$/iu, "");
  if (!/^\d[\d.,]*$/.test(compact)) return null;

  const lastComma = compact.lastIndexOf(",");
  const lastDot = compact.lastIndexOf(".");
  let normalized = compact;

  if (lastComma >= 0 && lastDot >= 0) {
    normalized =
      lastComma > lastDot
        ? compact.replace(/\./g, "").replace(",", ".")
        : compact.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = compact.replace(",", ".");
  } else if (lastDot >= 0) {
    const parts = compact.split(".");
    normalized =
      parts.length > 2 || parts.at(-1)?.length === 3
        ? compact.replace(/\./g, "")
        : compact;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return Math.round((negative ? -parsed : parsed) * 100) / 100;
}

function splitBankCsvLine(line: string, separator: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const next = line[index + 1];
    if (character === '"' && next === '"') {
      current += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === separator && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }

  cells.push(current.trim());
  return cells.map((cell) => cell.replace(/^"|"$/g, ""));
}

function detectBankCsvSeparator(line: string) {
  const candidates = [";", ",", "\t"];
  return candidates
    .map((separator) => ({
      separator,
      count: splitBankCsvLine(line, separator).length,
    }))
    .sort((left, right) => right.count - left.count)[0].separator;
}

function resolveBankCsvIndexes(headerCells: string[]) {
  const normalized = headerCells.map((cell) => cell.toLocaleLowerCase("de-DE"));
  const findIndex = (keywords: string[], fallback: number) => {
    const found = normalized.findIndex((cell) =>
      keywords.some((keyword) => cell.includes(keyword)),
    );
    return found >= 0 ? found : fallback;
  };

  return {
    date: findIndex(["datum", "date", "buchung"], 0),
    name: findIndex(["name", "auftraggeber", "empfaenger", "empfänger"], 1),
    purpose: findIndex(["verwendungszweck", "purpose", "text", "referenz"], 2),
    amount: findIndex(["betrag", "amount", "umsatz", "wert"], 3),
  };
}

export function parseBankCsv(
  source: string,
  importedAt = new Date().toISOString(),
): BankTransaction[] {
  if (source.length > MAX_BANK_IMPORT_CHARACTERS) {
    throw new Error("bank import too large");
  }

  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const separator = detectBankCsvSeparator(lines[0]);
  const firstLineCells = splitBankCsvLine(lines[0], separator);
  const hasHeader = firstLineCells.some((cell) =>
    /betrag|amount|umsatz|verwendungszweck|purpose|datum|date/i.test(cell),
  );
  const indexes = hasHeader
    ? resolveBankCsvIndexes(firstLineCells)
    : { date: 0, name: 1, purpose: 2, amount: 3 };
  const dataLines = hasHeader ? lines.slice(1) : lines;

  return dataLines.flatMap((line) => {
    const cells = splitBankCsvLine(line, separator);
    const date = cells[indexes.date] || "";
    const name = cells[indexes.name] || "";
    const purpose = cells[indexes.purpose] || "";
    const amount = parseBankAmount(cells[indexes.amount] || "");
    if (!date || amount === null) return [];
    return [createBankTransaction({ date, name, purpose, amount, importedAt })];
  });
}

function childElement(element: Element, localName: string) {
  return Array.from(element.children).find(
    (child) => child.localName === localName,
  );
}

function elementAtPath(element: Element, path: string[]) {
  return path.reduce<Element | undefined>(
    (current, localName) =>
      current ? childElement(current, localName) : undefined,
    element,
  );
}

function textAtPath(element: Element, path: string[]) {
  return elementAtPath(element, path)?.textContent?.trim() || "";
}

function descendantElements(element: Element, localName: string) {
  return Array.from(element.getElementsByTagNameNS("*", localName));
}

function firstPathText(element: Element, paths: string[][]) {
  for (const path of paths) {
    const value = textAtPath(element, path);
    if (value) return value;
  }
  return "";
}

function createBankTransaction(input: {
  date: string;
  name: string;
  purpose: string;
  amount: number;
  importedAt: string;
}) {
  const fingerprint = buildBankTransactionFingerprint(input);
  return {
    id: `BNK-${fingerprint}`,
    date: input.date,
    name: input.name,
    purpose: input.purpose,
    amount: input.amount,
    currency: "EUR" as const,
    fingerprint,
    importedAt: input.importedAt,
  };
}

function getCamtPartyName(detail: Element, creditDebit: string) {
  const preferredParty = creditDebit === "DBIT" ? "Cdtr" : "Dbtr";
  const fallbackParty = creditDebit === "DBIT" ? "Dbtr" : "Cdtr";
  return firstPathText(detail, [
    ["RltdPties", preferredParty, "Nm"],
    ["RltdPties", `Ultmt${preferredParty}`, "Nm"],
    ["RltdPties", fallbackParty, "Nm"],
  ]);
}

function getCamtPurpose(detail: Element) {
  const unstructured = descendantElements(detail, "Ustrd")
    .map((element) => element.textContent?.trim() || "")
    .filter(Boolean);
  const endToEndId = textAtPath(detail, ["Refs", "EndToEndId"]);
  const additionalInfo = textAtPath(detail, ["AddtlTxInf"]);
  const parts = [
    ...unstructured,
    endToEndId && endToEndId !== "NOTPROVIDED" ? endToEndId : "",
    additionalInfo,
  ].filter(Boolean);
  return Array.from(new Set(parts)).join(" | ");
}

export function parseCamt053(
  source: string,
  importedAt = new Date().toISOString(),
): BankImportResult {
  if (source.length > MAX_BANK_IMPORT_CHARACTERS) {
    throw new Error("bank import too large");
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) {
    throw new Error("unsafe XML declaration");
  }

  const documentNode = new DOMParser().parseFromString(
    source,
    "application/xml",
  );
  if (documentNode.getElementsByTagName("parsererror").length > 0) {
    throw new Error("invalid XML");
  }
  if (
    documentNode.documentElement.localName !== "Document" ||
    !documentNode.documentElement.namespaceURI?.includes("camt.053")
  ) {
    throw new Error("unsupported CAMT document");
  }

  const warnings: string[] = [];
  const transactions: BankTransaction[] = [];
  const entries = Array.from(
    documentNode.getElementsByTagNameNS("*", "Ntry"),
  );

  for (const entry of entries) {
    const currency =
      childElement(entry, "Amt")?.getAttribute("Ccy")?.toUpperCase() || "EUR";
    if (currency !== "EUR") {
      warnings.push(`Umsatz in ${currency} wurde nicht importiert.`);
      continue;
    }

    const entryAmount = parseBankAmount(textAtPath(entry, ["Amt"]));
    const creditDebit = textAtPath(entry, ["CdtDbtInd"]);
    const date =
      firstPathText(entry, [
        ["BookgDt", "Dt"],
        ["ValDt", "Dt"],
      ]) || "";
    const details = descendantElements(entry, "TxDtls");

    if (details.length === 0) {
      if (!date || entryAmount === null) continue;
      const purpose =
        textAtPath(entry, ["AddtlNtryInf"]) ||
        textAtPath(entry, ["NtryRef"]) ||
        "";
      transactions.push(
        createBankTransaction({
          date,
          name: "",
          purpose,
          amount: creditDebit === "DBIT" ? -Math.abs(entryAmount) : entryAmount,
          importedAt,
        }),
      );
      continue;
    }

    details.forEach((detail) => {
      const detailAmount =
        parseBankAmount(
          firstPathText(detail, [
            ["AmtDtls", "TxAmt", "Amt"],
            ["Amt"],
          ]),
        ) ?? (details.length === 1 ? entryAmount : null);
      if (!date || detailAmount === null) return;
      transactions.push(
        createBankTransaction({
          date,
          name: getCamtPartyName(detail, creditDebit),
          purpose:
            getCamtPurpose(detail) ||
            textAtPath(entry, ["AddtlNtryInf"]) ||
            "",
          amount:
            creditDebit === "DBIT"
              ? -Math.abs(detailAmount)
              : Math.abs(detailAmount),
          importedAt,
        }),
      );
    });
  }

  return { format: "camt.053", transactions, warnings };
}

export function parseBankImport(
  source: string,
  filename: string,
  importedAt = new Date().toISOString(),
): BankImportResult {
  const normalizedFilename = filename.toLocaleLowerCase("de-DE");
  if (normalizedFilename.endsWith(".csv")) {
    return {
      format: "csv",
      transactions: parseBankCsv(source, importedAt),
      warnings: [],
    };
  }
  if (normalizedFilename.endsWith(".xml")) {
    return parseCamt053(source, importedAt);
  }
  throw new Error("unsupported bank import format");
}

export function mergeBankTransactions(
  imported: BankTransaction[],
  existing: BankTransaction[],
  limit = MAX_STORED_BANK_TRANSACTIONS,
): BankTransactionMergeResult {
  const fingerprints = new Set(
    existing.map(
      (transaction) =>
        transaction.fingerprint ??
        buildBankTransactionFingerprint(transaction),
    ),
  );
  const newTransactions = imported.filter((transaction) => {
    const fingerprint =
      transaction.fingerprint ?? buildBankTransactionFingerprint(transaction);
    if (fingerprints.has(fingerprint)) return false;
    fingerprints.add(fingerprint);
    return true;
  });

  const storedNewTransactions = newTransactions.slice(0, Math.max(0, limit));
  return {
    transactions: [...storedNewTransactions, ...existing].slice(0, limit),
    importedCount: storedNewTransactions.length,
    duplicateCount: imported.length - newTransactions.length,
    truncatedCount: newTransactions.length - storedNewTransactions.length,
  };
}
