import { parseCsvBuffer } from "@/lib/import/parsers/csv";
import { parsePdfBuffer } from "@/lib/import/parsers/pdf";
import { parseXlsxBuffer } from "@/lib/import/parsers/xlsx";
import type { ParsedTableResult } from "@/lib/import/types";
import type { AllowedImportFileType } from "@/lib/import/validate";

export async function parseStatementFile(params: {
  fileType: AllowedImportFileType;
  buffer: Buffer;
  sheetName?: string;
}): Promise<ParsedTableResult> {
  switch (params.fileType) {
    case "csv":
      return parseCsvBuffer(params.buffer);
    case "xlsx":
      return parseXlsxBuffer(params.buffer, params.sheetName);
    case "pdf":
      return parsePdfBuffer(params.buffer);
  }
}
