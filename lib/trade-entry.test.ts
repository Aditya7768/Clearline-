import { describe, expect, it } from "vitest";
import {
  autoGuessCsvMapping,
  buildProblemRowsCsv,
  parseCsvText,
  parseFlexibleNumber,
  parseStatementTextOrHtml,
  previewMappedImport,
} from "./trade-entry";
import type { Trade } from "./types";

describe("lib/trade-entry", () => {
  it("parses European and US decimal formats", () => {
    expect(parseFlexibleNumber("1,234.56")).toBe(1234.56);
    expect(parseFlexibleNumber("1.234,56")).toBe(1234.56);
    expect(parseFlexibleNumber("0,85")).toBe(0.85);
    expect(parseFlexibleNumber("-$350.00")).toBe(-350);
  });

  it("imports a 100-row CSV, skips duplicates on re-upload, and exports exact problem rows", () => {
    const headers = "Ticket,Symbol,Type,Open Time,Close Time,Lots,Open Price,Close Price,S/L,Profit";
    const rows: string[] = [];
    for (let i = 1; i <= 100; i++) {
      const day = String(((i - 1) % 28) + 1).padStart(2, "0");
      rows.push(
        `${1000 + i},EURUSD,Buy,2026-11-${day} 09:00:00,2026-11-${day} 10:00:00,0.50,1.0500,1.0520,1.0480,100.00`
      );
    }
    // Add 2 invalid rows
    rows.push(`9001,,Buy,2026-11-10 09:00:00,2026-11-10 10:00:00,0.50,1.0500,1.0520,1.0480,50.00`);
    rows.push(`9002,GBPUSD,Buy,bad-date,2026-11-10 10:00:00,0,1.2500,1.2520,1.2480,50.00`);

    const csv = [headers, ...rows].join("\n");
    const parsed = parseCsvText(csv);
    const mapping = autoGuessCsvMapping(parsed.headers);

    const preview1 = previewMappedImport({
      rows: parsed.rows,
      mapping,
      existingTrades: [],
      accountSize: 25000,
      sourceTimezone: "UTC",
      entryMethod: "csv",
      sourceRef: "sample.csv",
    });

    expect(preview1.validTrades).toHaveLength(100);
    expect(preview1.duplicateTrades).toHaveLength(0);
    expect(preview1.problems).toHaveLength(2);

    const problemCsv = buildProblemRowsCsv(preview1.problems);
    expect(problemCsv).toContain("9001");
    expect(problemCsv).toContain("9002");

    // Re-upload same CSV against already-imported trades
    const existingTrades: Trade[] = preview1.validTrades.map((vt, idx) => ({
      ...vt,
      id: `imported-${idx}`,
      userId: "u-1",
      brokeRules: [],
      nearNews: false,
      newsMode: "ignore",
    }));

    const preview2 = previewMappedImport({
      rows: parsed.rows,
      mapping,
      existingTrades,
      accountSize: 25000,
      sourceTimezone: "UTC",
      entryMethod: "csv",
      sourceRef: "sample.csv",
    });

    expect(preview2.validTrades).toHaveLength(0);
    expect(preview2.duplicateTrades).toHaveLength(100);
  });

  it("parses HTML statement rows from MT4/MT5 export", () => {
    const html = `
      <table>
        <tr><td>51001</td><td>2026.12.05 09:15:00</td><td>buy</td><td>0.50</td><td>XAUUSD</td><td>2640.00</td><td>2635.00</td><td>2655.00</td><td>2026.12.05 10:05:00</td><td>2649.00</td><td>-3.50</td><td>0.00</td><td>0.00</td><td>450.00</td></tr>
      </table>
    `;
    const parsed = parseStatementTextOrHtml(html);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].Ticket).toBe("51001");
    expect(parsed.rows[0].Symbol).toBe("XAUUSD");
    expect(parsed.rows[0].Profit).toBe("450.00");
  });
});
