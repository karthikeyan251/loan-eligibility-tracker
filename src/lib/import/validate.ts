import path from "node:path";

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMPORT_ROWS = 20_000;

export type AllowedImportFileType = "csv" | "xlsx" | "pdf";

const ALLOWED_EXTENSIONS = new Set([".csv", ".xlsx", ".pdf"]);

const ALLOWED_MIMES: Record<AllowedImportFileType, Set<string>> = {
  csv: new Set([
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "text/plain",
    "",
  ]),
  xlsx: new Set([
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/octet-stream",
    "",
  ]),
  pdf: new Set(["application/pdf", "application/octet-stream", ""]),
};

export type FileValidationResult =
  | {
      ok: true;
      fileType: AllowedImportFileType;
      sanitizedFileName: string;
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

export function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName || "statement");
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return cleaned || "statement";
}

function hasPdfMagicBytes(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
}

function hasZipMagicBytes(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)
  );
}

function containsMacroPayload(buf: Buffer): boolean {
  // OOXML macro payloads contain vbaProject.bin inside the ZIP archive
  return buf.includes(Buffer.from("vbaProject.bin", "ascii"));
}

function looksLikeTextCsv(buf: Buffer): boolean {
  if (buf.length === 0) return false;
  // Reject common binary signatures (EXE, ZIP, PDF, PNG, JPEG, ELF)
  if (hasPdfMagicBytes(buf) || hasZipMagicBytes(buf)) return false;
  if (buf[0] === 0x4d && buf[1] === 0x5a) return false; // MZ (EXE/DLL)
  if (buf[0] === 0x7f && buf[1] === 0x45) return false; // ELF

  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  for (let i = 0; i < sample.length; i += 1) {
    if (sample[i] === 0x00) {
      return false; // NUL byte -> binary
    }
  }
  return true;
}

export function validateImportFile(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): FileValidationResult {
  const sanitizedFileName = sanitizeFileName(params.fileName);
  const ext = path.extname(sanitizedFileName).toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      code: "UNSUPPORTED_FILE_TYPE",
      message: "Only .csv, .xlsx, and .pdf files are supported.",
    };
  }

  if (params.buffer.length === 0) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      message: "The uploaded file is empty.",
    };
  }

  if (params.buffer.length > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      message: "File exceeds the 10 MB maximum size limit.",
    };
  }

  const fileType = ext.slice(1) as AllowedImportFileType;
  const normalizedMime = (params.mimeType || "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_MIMES[fileType].has(normalizedMime)) {
    return {
      ok: false,
      code: "INVALID_MIME_TYPE",
      message: `MIME type "${normalizedMime}" does not match a ${fileType.toUpperCase()} file.`,
    };
  }

  if (fileType === "pdf") {
    if (!hasPdfMagicBytes(params.buffer)) {
      return {
        ok: false,
        code: "INVALID_MAGIC_BYTES",
        message: "File signature does not match a valid PDF document.",
      };
    }
  } else if (fileType === "xlsx") {
    if (!hasZipMagicBytes(params.buffer)) {
      return {
        ok: false,
        code: "INVALID_MAGIC_BYTES",
        message: "File signature does not match a valid XLSX workbook.",
      };
    }
    if (containsMacroPayload(params.buffer)) {
      return {
        ok: false,
        code: "MACROS_NOT_ALLOWED",
        message: "Macro-enabled spreadsheets are not allowed for security reasons.",
      };
    }
  } else if (fileType === "csv") {
    if (!looksLikeTextCsv(params.buffer)) {
      return {
        ok: false,
        code: "INVALID_CSV_CONTENT",
        message: "File does not appear to be a valid UTF-8/ASCII CSV text file.",
      };
    }
  }

  return {
    ok: true,
    fileType,
    sanitizedFileName,
  };
}
