import * as XLSX from "xlsx";
import { matrixToParsedTable } from "@/lib/import/parsers/table-detect";
import type { ParsedTableResult } from "@/lib/import/types";

export function parseXlsxBuffer(
  buffer: Buffer,
  requestedSheetName?: string
): ParsedTableResult {
  const workbook = XLSX.read(buffer, {
    type: "buffer",
    cellDates: false,
    raw: false,
  });

  const sheets = workbook.SheetNames;
  if (sheets.length === 0) {
    return { headers: [], rows: [], sheets: [] };
  }

  const activeSheet =
    requestedSheetName && sheets.includes(requestedSheetName)
      ? requestedSheetName
      : sheets[0]!;

  const sheet = workbook.Sheets[activeSheet];
  if (!sheet) {
    return { headers: [], rows: [], sheets, activeSheet };
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: false,
    blankrows: false,
  });

  const stringMatrix = matrix.map((row) =>
    Array.isArray(row) ? row.map((cell) => String(cell ?? "").trim()) : []
  );

  return matrixToParsedTable(stringMatrix, {
    sheets,
    activeSheet,
  });
}
