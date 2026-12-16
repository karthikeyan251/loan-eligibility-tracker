import { MAX_IMPORT_ROWS } from "@/lib/import/validate";
import type { ParsedTableResult, RawParsedRow } from "@/lib/import/types";

const HEADER_HINTS = [
  "date",
  "txn",
  "description",
  "narration",
  "particulars",
  "details",
  "amount",
  "debit",
  "credit",
  "withdrawal",
  "deposit",
  "status",
  "type",
  "remarks",
];

function makeUniqueHeaders(cells: string[]): string[] {
  const seen = new Map<string, number>();
  return cells.map((raw, idx) => {
    const base = raw.trim() || `Column_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

export function detectHeaderRowIndex(matrix: string[][]): number {
  const limit = Math.min(matrix.length, 25);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i += 1) {
    const row = matrix[i] ?? [];
    const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
    if (nonEmpty.length < 2) continue;

    let score = nonEmpty.length;
    for (const cell of nonEmpty) {
      const lower = cell.toLowerCase();
      if (HEADER_HINTS.some((hint) => lower.includes(hint))) {
        score += 5;
      }
      // Penalize purely numeric rows or date-looking data rows
      if (/^\d[\d,./-]*$/.test(lower)) {
        score -= 2;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function matrixToParsedTable(
  matrix: string[][],
  extra?: Partial<ParsedTableResult>
): ParsedTableResult {
  const cleanMatrix = matrix.filter((row) =>
    row.some((cell) => cell.trim().length > 0)
  );

  if (cleanMatrix.length === 0) {
    return {
      headers: [],
      rows: [],
      ...extra,
    };
  }

  const headerIdx = detectHeaderRowIndex(cleanMatrix);
  const rawHeaderRow = cleanMatrix[headerIdx] ?? [];
  const headers = makeUniqueHeaders(rawHeaderRow);

  const dataRows = cleanMatrix.slice(headerIdx + 1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `ROW_LIMIT_EXCEEDED: File contains ${dataRows.length} rows, exceeding the ${MAX_IMPORT_ROWS.toLocaleString("en-IN")} row limit.`
    );
  }

  const rows: RawParsedRow[] = dataRows.map((cellsArr, idx) => {
    const cells: Record<string, string> = {};
    headers.forEach((header, colIdx) => {
      cells[header] = (cellsArr[colIdx] ?? "").trim();
    });
    return {
      rowNumber: headerIdx + idx + 2, // 1-based sheet/file row number
      cells,
    };
  });

  return {
    headers,
    rows,
    ...extra,
  };
}
