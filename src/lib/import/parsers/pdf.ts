import path from "node:path";
import { pathToFileURL } from "node:url";
import { matrixToParsedTable } from "@/lib/import/parsers/table-detect";
import type { ParsedTableResult } from "@/lib/import/types";

export const UNSUPPORTED_PDF_MESSAGE =
  "This PDF layout isn't supported yet, try CSV/XLSX or map columns manually";

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
}

function groupTextItemsIntoLines(items: PdfTextItemLike[]): string[][] {
  const positioned = items
    .filter((item) => typeof item.str === "string" && item.str.trim().length > 0)
    .map((item) => ({
      text: (item.str ?? "").trim(),
      x: item.transform?.[4] ?? 0,
      y: item.transform?.[5] ?? 0,
    }));

  if (positioned.length === 0) return [];

  // Sort top-to-bottom (higher Y first in PDF coordinates), then left-to-right
  positioned.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3) {
      return b.y - a.y;
    }
    return a.x - b.x;
  });

  const lines: Array<{ y: number; tokens: Array<{ x: number; text: string }> }> = [];
  for (const item of positioned) {
    const existing = lines.find((line) => Math.abs(line.y - item.y) <= 3);
    if (existing) {
      existing.tokens.push({ x: item.x, text: item.text });
    } else {
      lines.push({ y: item.y, tokens: [{ x: item.x, text: item.text }] });
    }
  }

  return lines.map((line) => {
    line.tokens.sort((a, b) => a.x - b.x);
    // Join tokens on the same line that are very close (< 8pt apart), split wider column gaps
    const cols: string[] = [];
    let current = "";
    let prevEnd = -Infinity;

    for (const token of line.tokens) {
      // If pipe-delimited single string line, split by pipe or multi-space
      if (token.text.includes("|") && line.tokens.length === 1) {
        return token.text.split("|").map((p) => p.trim());
      }
      if (current === "") {
        current = token.text;
      } else if (token.x - prevEnd > 14) {
        cols.push(current.trim());
        current = token.text;
      } else {
        current = `${current} ${token.text}`;
      }
      prevEnd = token.x + token.text.length * 4.2;
    }
    if (current.trim()) {
      cols.push(current.trim());
    }

    // Fallback: if line came back as 1 string with 2+ spaces separating columns
    if (cols.length === 1 && /\s{2,}/.test(cols[0]!)) {
      return cols[0]!.split(/\s{2,}/).map((c) => c.trim());
    }
    return cols;
  });
}

export async function parsePdfBuffer(buffer: Buffer): Promise<ParsedTableResult> {
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const workerPath = path.resolve(
      process.cwd(),
      "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
    );
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;

    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useWorkerFetch: false,
      verbosity: 0,
    });

    const doc = await loadingTask.promise;
    const allRows: string[][] = [];

    for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageLines = groupTextItemsIntoLines(
        textContent.items as PdfTextItemLike[]
      );
      allRows.push(...pageLines);
    }

    await loadingTask.destroy();

    const parsed = matrixToParsedTable(allRows, { pdfBestEffort: true });
    if (parsed.headers.length < 3 || parsed.rows.length === 0) {
      return {
        headers: [],
        rows: [],
        pdfBestEffort: true,
        unsupportedPdfMessage: UNSUPPORTED_PDF_MESSAGE,
      };
    }

    return parsed;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("ROW_LIMIT_EXCEEDED:")
    ) {
      throw error;
    }
    return {
      headers: [],
      rows: [],
      pdfBestEffort: true,
      unsupportedPdfMessage: UNSUPPORTED_PDF_MESSAGE,
    };
  }
}
