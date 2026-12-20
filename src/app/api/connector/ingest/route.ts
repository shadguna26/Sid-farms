import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyConnectorApiKeyInDb } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  runImportPipeline,
  sha256Hex,
  type ImportDocType,
  type NormalizedImportRow,
} from "@/lib/import-pipeline";

const ConnectorBodySchema = z.object({
  docType: z.enum(["DISPATCH", "SALE", "PAYMENT"]).optional().default("DISPATCH"),
  rows: z.array(z.record(z.string(), z.unknown())).optional(),
  record: z.record(z.string(), z.unknown()).optional(),
});

/**
 * SIMULATED API Connector endpoint.
 * Protected by hashed X-API-Key in DB + optional Idempotency-Key header.
 * Logs every request to ConnectorLog.
 * NOTE: Not a live ERPNext / OMS connection.
 */
export async function POST(req: Request) {
  const { ok, keyHash } = await verifyConnectorApiKeyInDb(req);
  const idempotencyKey = req.headers.get("idempotency-key") || undefined;

  if (!ok) {
    await prisma.connectorLog.create({
      data: {
        endpoint: "/api/connector/ingest",
        idempotencyKey: idempotencyKey ? `REJECTED-${Date.now()}-${idempotencyKey}` : undefined,
        apiKeyHash: keyHash || "MISSING",
        status: "REJECTED",
        httpStatus: 401,
        payloadHash: "",
        errorMessage: "Invalid or missing x-api-key header.",
      },
    }).catch(() => {});
    return NextResponse.json({ error: "Invalid or missing x-api-key header." }, { status: 401 });
  }

  try {
    const rawBody = await req.text();
    const payloadHash = sha256Hex(rawBody);

    if (idempotencyKey) {
      const prior = await prisma.connectorLog.findUnique({
        where: {
          connectorName_idempotencyKey: {
            connectorName: "OMS_SIMULATED",
            idempotencyKey,
          },
        },
      });
      if (prior) {
        return NextResponse.json({
          connector: "SIMULATED_LOCAL_CONNECTOR",
          disclaimer: "Simulated endpoint — not a live ERPNext/OMS link.",
          idempotentReplay: true,
          batchId: prior.batchId,
          status: "DUPLICATE",
        });
      }
    }

    const parsed = ConnectorBodySchema.safeParse(JSON.parse(rawBody));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid JSON payload.", issues: parsed.error.issues }, { status: 400 });
    }

    const docType = parsed.data.docType as ImportDocType;
    const rows = (parsed.data.rows ?? (parsed.data.record ? [parsed.data.record] : [])) as unknown as NormalizedImportRow[];
    if (rows.length === 0) {
      return NextResponse.json({ error: "Provide non-empty rows[] or record object." }, { status: 400 });
    }

    const result = await runImportPipeline({
      sourceChannel: "API_SIMULATED",
      docType,
      rows,
      uploadedBy: "Simulated API Connector",
      actorRole: "ADMIN",
      fileName: `simulated-api-${docType.toLowerCase()}`,
    });

    await prisma.connectorLog.create({
      data: {
        endpoint: "/api/connector/ingest",
        idempotencyKey,
        apiKeyHash: keyHash,
        status: "ACCEPTED",
        httpStatus: 200,
        payloadHash,
        batchId: result.batchId,
      },
    });

    return NextResponse.json({
      connector: "SIMULATED_LOCAL_CONNECTOR",
      disclaimer: "Simulated endpoint — not a live ERPNext/OMS link.",
      ...result,
    });
  } catch (err) {
    console.error("Connector ingest error:", err);
    return NextResponse.json({ error: "Failed to ingest payload." }, { status: 500 });
  }
}
