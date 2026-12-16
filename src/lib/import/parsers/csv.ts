import Papa from "papaparse";
import { matrixToParsedTable } from "@/lib/import/parsers/table-detect";
import type { ParsedTableResult } from "@/lib/import/types";

export function parseCsvBuffer(buffer: Buffer): ParsedTableResult {
  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const parsed = Papa.parse<string[]>(text, {
    skipEmptyLines: "greedy",
    dynamicTyping: false,
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(
      parsed.errors[0]?.message ?? "Unable to parse CSV content."
    );
  }

  const matrix = parsed.data.map((row) =>
    Array.isArray(row) ? row.map((cell) => String(cell ?? "").trim()) : []
  );

  return matrixToParsedTable(matrix);
}
