import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import ExcelJS from "exceljs";
import { parse } from "csv-parse/sync";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateFileMagicAndExt(fileName: string, buffer: Buffer): ".csv" | ".xlsx" {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    // ZIP/XLSX magic bytes: PK\x03\x04
    if (
      buffer.length < 4 ||
      buffer[0] !== 0x50 ||
      buffer[1] !== 0x4b ||
      buffer[2] !== 0x03 ||
      buffer[3] !== 0x04
    ) {
      throw new Error("Invalid XLSX file: magic bytes do not match ZIP/OOXML signature.");
    }
    return ".xlsx";
  }

  if (lower.endsWith(".csv")) {
    // Reject binary files masquerading as .csv (NUL bytes or ZIP signature)
    if (buffer.includes(0x00)) {
      throw new Error("Invalid CSV file: binary NUL bytes detected.");
    }
    if (buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b) {
      throw new Error("Invalid CSV file: ZIP archive signature detected.");
    }
    return ".csv";
  }

  throw new Error("Only .csv and .xlsx files are accepted.");
}

export async function storeUploadedFileOutsideWebRoot(
  originalName: string,
  buffer: Buffer
): Promise<string> {
  const baseDir = path.resolve(
    /*turbopackIgnore: true*/ process.cwd(),
    process.env.UPLOAD_STORAGE_DIR || "./storage/uploads"
  );
  await fs.mkdir(baseDir, { recursive: true });
  const ext = path.extname(originalName).toLowerCase() || ".bin";
  const safeName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(baseDir, safeName);
  await fs.writeFile(fullPath, buffer);
  return fullPath;
}

export async function parseSpreadsheetBuffer(
  ext: ".csv" | ".xlsx",
  buffer: Buffer
): Promise<Array<Record<string, unknown>>> {
  if (ext === ".csv") {
    return parse(buffer.toString("utf8"), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Array<Record<string, unknown>>;
  }

  const workbook = new ExcelJS.Workbook();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await workbook.xlsx.load(buffer as any);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error("Excel workbook has no worksheets.");
  }

  const headers: string[] = [];
  sheet.getRow(1).eachCell((cell, colNum) => {
    headers[colNum] = String(cell.value ?? "").trim();
  });

  const rows: Array<Record<string, unknown>> = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    row.eachCell((cell, colNum) => {
      const h = headers[colNum];
      if (!h) return;
      const v = cell.value;
      // Ignore formulas/macros: use evaluated result if present, never raw formula string
      if (v && typeof v === "object" && "formula" in v) {
        obj[h] = "result" in v ? v.result ?? "" : "";
      } else if (v && typeof v === "object" && "text" in v) {
        obj[h] = v.text;
      } else if (v instanceof Date) {
        obj[h] = v.toISOString().slice(0, 10);
      } else {
        obj[h] = v;
      }
      if (obj[h] !== null && obj[h] !== undefined && String(obj[h]).trim() !== "") {
        hasValue = true;
      }
    });
    if (hasValue) rows.push(obj);
  });

  return rows;
}
