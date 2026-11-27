import {
  buildBankTransactionFingerprint,
  inspectBankTransactions,
  mergeBankTransactions,
  normalizeBankTransaction,
  parseBankCsv,
  parseBankImport,
  parseCamt053,
} from "@/domain/bankTransactions";

const importedAt = "2026-07-29T12:00:00.000Z";

describe("bank transactions", () => {
  it("keeps the existing German CSV import deterministic", () => {
    const transactions = parseBankCsv(
      'Datum;Name;Verwendungszweck;Betrag\n2026-07-01;"Müller GmbH";"RE-123";"1.190,00"',
      importedAt,
    );

    expect(transactions).toHaveLength(1);
    expect(transactions[0]).toMatchObject({
      date: "2026-07-01",
      name: "Müller GmbH",
      purpose: "RE-123",
      amount: 1190,
      currency: "EUR",
      importedAt,
    });
    expect(transactions[0].id).toBe(
      `BNK-${buildBankTransactionFingerprint(transactions[0])}`,
    );
  });

  it("reads incoming CAMT.053 transactions with debtor and reference", () => {
    const result = parseCamt053(
      `<?xml version="1.0" encoding="UTF-8"?>
      <Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
        <BkToCstmrStmt><Stmt><Ntry>
          <Amt Ccy="EUR">1190.00</Amt>
          <CdtDbtInd>CRDT</CdtDbtInd>
          <BookgDt><Dt>2026-07-02</Dt></BookgDt>
          <NtryDtls><TxDtls>
            <Refs><EndToEndId>RE-123</EndToEndId></Refs>
            <AmtDtls><TxAmt><Amt Ccy="EUR">1190.00</Amt></TxAmt></AmtDtls>
            <RltdPties><Dbtr><Nm>Müller GmbH</Nm></Dbtr></RltdPties>
            <RmtInf><Ustrd>Zahlung Metallbau</Ustrd></RmtInf>
          </TxDtls></NtryDtls>
        </Ntry></Stmt></BkToCstmrStmt>
      </Document>`,
      importedAt,
    );

    expect(result).toMatchObject({
      format: "camt.053",
      warnings: [],
    });
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-07-02",
      name: "Müller GmbH",
      purpose: "Zahlung Metallbau | RE-123",
      amount: 1190,
      currency: "EUR",
    });
  });

  it("keeps debits negative and skips foreign currencies", () => {
    const result = parseCamt053(
      `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
        <BkToCstmrStmt><Stmt>
          <Ntry>
            <Amt Ccy="EUR">50.25</Amt><CdtDbtInd>DBIT</CdtDbtInd>
            <BookgDt><Dt>2026-07-03</Dt></BookgDt>
            <NtryDtls><TxDtls>
              <RltdPties><Cdtr><Nm>Lieferant AG</Nm></Cdtr></RltdPties>
              <RmtInf><Ustrd>Material</Ustrd></RmtInf>
            </TxDtls></NtryDtls>
          </Ntry>
          <Ntry>
            <Amt Ccy="USD">10.00</Amt><CdtDbtInd>CRDT</CdtDbtInd>
            <BookgDt><Dt>2026-07-04</Dt></BookgDt>
          </Ntry>
        </Stmt></BkToCstmrStmt>
      </Document>`,
      importedAt,
    );

    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      name: "Lieferant AG",
      amount: -50.25,
    });
    expect(result.warnings).toEqual([
      "Umsatz in USD wurde nicht importiert.",
    ]);
  });

  it("rejects unsafe XML and unsupported statement documents", () => {
    expect(() =>
      parseCamt053(
        '<!DOCTYPE x [<!ENTITY ext SYSTEM "file:///secret">]><Document />',
      ),
    ).toThrow("unsafe XML declaration");
    expect(() =>
      parseBankImport("<Document />", "statement.xml"),
    ).toThrow("unsupported CAMT document");
  });

  it("normalizes restored transactions and deduplicates imports", () => {
    const existing = normalizeBankTransaction({
      id: "legacy",
      date: "2026-07-05",
      name: "Kunde",
      purpose: "RE-5",
      amount: 100,
      importedAt,
    });
    expect(existing).not.toBeNull();

    const duplicate = {
      ...existing!,
      id: "duplicate-id",
    };
    const next = mergeBankTransactions([duplicate], [existing!]);

    expect(next).toMatchObject({
      importedCount: 0,
      duplicateCount: 1,
      truncatedCount: 0,
    });
    expect(next.transactions).toEqual([existing]);
  });

  it("reports transactions that cannot be stored within the local limit", () => {
    const imported = [
      {
        ...parseBankCsv(
          "Datum;Name;Verwendungszweck;Betrag\n2026-07-06;Kunde;RE-6;10,00",
          importedAt,
        )[0],
      },
      {
        ...parseBankCsv(
          "Datum;Name;Verwendungszweck;Betrag\n2026-07-07;Kunde;RE-7;20,00",
          importedAt,
        )[0],
      },
    ];

    expect(mergeBankTransactions(imported, [], 1)).toMatchObject({
      transactions: [imported[0]],
      importedCount: 1,
      duplicateCount: 0,
      truncatedCount: 1,
    });
  });

  it("rejects invalid, foreign-currency and duplicate restored transactions", () => {
    const valid = parseBankCsv(
      "Datum;Name;Verwendungszweck;Betrag\n2026-07-08;Kunde;RE-8;30,00",
      importedAt,
    )[0];

    expect(inspectBankTransactions([valid])).toMatchObject({
      valid: true,
      invalidEntries: 0,
      transactions: [valid],
    });
    expect(
      inspectBankTransactions([{ ...valid, currency: "USD" }]),
    ).toMatchObject({
      valid: false,
      issue: "invalid_entry",
    });
    expect(inspectBankTransactions([valid, { ...valid, id: "copy" }])).toMatchObject(
      {
        valid: false,
        issue: "duplicate",
      },
    );
    expect(inspectBankTransactions({ transaction: valid })).toMatchObject({
      valid: false,
      issue: "invalid_structure",
    });
  });
});
