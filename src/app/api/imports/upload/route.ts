import { NextResponse } from "next/server";
import { canPerformAction, getSessionUser, verifyCsrfOrigin } from "@/lib/auth";
import {
  runImportPipeline,
  sha256Hex,
  type ImportDocType,
  type NormalizedImportRow,
} from "@/lib/import-pipeline";
import {
  MAX_UPLOAD_BYTES,
  parseSpreadsheetBuffer,
  storeUploadedFileOutsideWebRoot,
  validateFileMagicAndExt,
} from "@/lib/file-validation";

function parseColumnMapping(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function mapRecord(raw: Record<string, unknown>, mapping: Record<string, string>): NormalizedImportRow {
  const get = (field: string, fallbacks: string[] = []): string => {
    const mappedKey = mapping[field];
    if (mappedKey && raw[mappedKey] !== undefined && raw[mappedKey] !== null) {
      return String(raw[mappedKey]).trim();
    }
    for (const k of [field, ...fallbacks]) {
      if (raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== "") {
        return String(raw[k]).trim();
      }
    }
    return "";
  };

  const qtyRaw = get("qtyPacks", ["qty", "dispatchedQtyPacks", "soldQtyPacks", "packs"]);
  const amtRaw = get("amountPaise", ["amount", "paise"]);
  const reasonQtyRaw = get("reasonQtyPacks", ["reasonQty"]);

  return {
    externalRef: get("externalRef", ["ref", "external_ref", "doc_ref"]),
    poNumber: get("poNumber", ["po_number", "po", "orderRef"]) || undefined,
    date: get("date", ["movementDate", "saleDate", "paymentDate", "deliveryDate"]),
    partyCodeOrAlias: get("partyCodeOrAlias", ["party", "partyCode", "customer", "party_code"]) || undefined,
    skuCodeOrAlias: get("skuCodeOrAlias", ["sku", "skuCode", "sku_code"]) || undefined,
    fromLocationCode: get("fromLocationCode", ["from", "fromCode", "from_location"]) || undefined,
    toLocationCode: get("toLocationCode", ["to", "toCode", "destination", "to_location"]) || undefined,
    movementType: get("movementType", ["movement_type", "type"]) || undefined,
    qtyPacks: qtyRaw !== "" ? Number(qtyRaw) : undefined,
    amountPaise: amtRaw !== "" ? Number(amtRaw) : undefined,
    invoiceNumber: get("invoiceNumber", ["invoice", "invoice_number"]) || undefined,
    mode: get("mode", ["paymentMode", "payment_mode"]) || undefined,
    reasonCode: get("reasonCode", ["reason", "reason_code"]) || undefined,
    reasonQtyPacks: reasonQtyRaw !== "" ? Number(reasonQtyRaw) : undefined,
    notes: get("notes", ["remarks"]) || undefined,
    vehicleRef: get("vehicleRef", ["vehicle", "vehicle_ref"]) || undefined,
  };
}

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Invalid CSRF origin." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canPerformAction(user.role, "WRITE")) {
    return NextResponse.json({ error: "Forbidden: Viewer role cannot upload files." }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const docType = String(formData.get("docType") || "DISPATCH").toUpperCase() as ImportDocType;
    const mapping = parseColumnMapping(formData.get("mapping") as string | null);

    if (!["DISPATCH", "SALE", "PAYMENT"].includes(docType)) {
      return NextResponse.json({ error: "Invalid docType." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please attach a CSV or XLSX file." }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "File exceeds 10 MB limit." }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const ext = validateFileMagicAndExt(file.name, buffer);
    const fileHash = sha256Hex(buffer);

    // Store outside web root for auditability
    await storeUploadedFileOutsideWebRoot(file.name, buffer);

    const rawRows = await parseSpreadsheetBuffer(ext, buffer);
    const normalized = rawRows.map((r) => mapRecord(r, mapping));

    const result = await runImportPipeline({
      sourceChannel: ext === ".xlsx" ? "EXCEL" : "CSV",
      docType,
      rows: normalized,
      uploadedBy: user.name,
      actorRole: user.role,
      fileName: file.name,
      fileHash,
    });

    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to parse or import file.";
    const status = msg.startsWith("Invalid") || msg.startsWith("Only") ? 400 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
