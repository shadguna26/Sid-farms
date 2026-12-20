import bcrypt from "bcryptjs";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { recomputeAllRecon } from "@/lib/reconcile-sync";
import { hashApiKey } from "@/lib/auth";

export async function resetAndSeedDatabase(prismaClient?: PrismaClient) {
  const db = prismaClient ?? new PrismaClient();

  // Delete in dependency order
  await db.auditEvent.deleteMany();
  await db.connectorLog.deleteMany();
  await db.mappingTemplate.deleteMany();
  await db.importRow.deleteMany();
  await db.importBatch.deleteMany();
  await db.exceptionComment.deleteMany();
  await db.exception.deleteMany();
  await db.reconResult.deleteMany();
  await db.evidence.deleteMany();
  await db.customerComplaint.deleteMany();
  await db.receiverConfirmation.deleteMany();
  await db.paymentAllocation.deleteMany();
  await db.payment.deleteMany();
  await db.shortSupplyAdjustment.deleteMany();
  await db.invoice.deleteMany();
  await db.sale.deleteMany();
  await db.movement.deleteMany();
  await db.planVersion.deleteMany();
  await db.orderLine.deleteMany();
  await db.partyAlias.deleteMany();
  await db.skuAlias.deleteMany();
  await db.partyDestination.deleteMany();
  await db.reasonCode.deleteMany();
  await db.sku.deleteMany();
  await db.party.deleteMany();
  await db.location.deleteMany();
  await db.setting.deleteMany();
  await db.apiKey.deleteMany();
  await db.session.deleteMany();
  await db.user.deleteMany();

  // 0. Configurable Business Settings (never hardcoded)
  await db.setting.createMany({
    data: [
      { key: "sale_basis", value: "destination_sale", description: "Source of confirmed sales quantity (destination_sale)" },
      { key: "invoice_basis", value: "ordered", description: "Invoice basis: ordered | delivered" },
      { key: "plan_cutoff", value: "T-2 08:00", description: "Cutoff time for T-2 distribution plan freeze" },
      { key: "payment_grain", value: "invoice", description: "Payment allocation grain: invoice | party" },
      { key: "price_basis", value: "pre_tax_pack", description: "Price comparison basis: pre_tax_pack" },
      { key: "order_close_time", value: "22:00", description: "Daily close cutoff hour (+05:30) before pending becomes shortage" },
      { key: "delivery_basis", value: "outward_delivery_only", description: "Actual deliveries count OUTWARD_DELIVERY only" },
    ],
  });

  // 0b. Hashed Simulated Connector API Key
  const rawConnectorKey = process.env.CONNECTOR_API_KEY || "dairyflow-sim-key-2026";
  await db.apiKey.create({
    data: {
      name: "OMS_SIMULATED_DEFAULT",
      keyHash: hashApiKey(rawConnectorKey),
      active: true,
    },
  });

  // 0c. Default Mapping Templates
  await db.mappingTemplate.createMany({
    data: [
      {
        name: "Default Inventory Exchange (Dispatch)",
        docType: "DISPATCH",
        mappingJson: JSON.stringify({
          externalRef: "externalRef",
          poNumber: "poNumber",
          date: "date",
          fromLocationCode: "fromLocationCode",
          toLocationCode: "toLocationCode",
          skuCodeOrAlias: "skuCodeOrAlias",
          qtyPacks: "qtyPacks",
          movementType: "movementType",
          reasonCode: "reasonCode",
        }),
        createdBy: "System",
      },
      {
        name: "Default Sales Confirmation",
        docType: "SALE",
        mappingJson: JSON.stringify({
          externalRef: "externalRef",
          poNumber: "poNumber",
          date: "date",
          partyCodeOrAlias: "partyCodeOrAlias",
          toLocationCode: "toLocationCode",
          skuCodeOrAlias: "skuCodeOrAlias",
          qtyPacks: "qtyPacks",
          reasonCode: "reasonCode",
        }),
        createdBy: "System",
      },
    ],
  });

  // 1. Users (3 roles)
  const adminHash = await bcrypt.hash("Admin@123", 10);
  const analystHash = await bcrypt.hash("Analyst@123", 10);
  const viewerHash = await bcrypt.hash("Viewer@123", 10);

  await db.user.createMany({
    data: [
      { email: "admin@dairyflow.demo", name: "Ananya Rao", passwordHash: adminHash, role: "ADMIN" },
      { email: "analyst@dairyflow.demo", name: "Karthik Nair", passwordHash: analystHash, role: "ANALYST" },
      { email: "viewer@dairyflow.demo", name: "Meera Reddy", passwordHash: viewerHash, role: "VIEWER" },
    ],
  });

  // 2. Reason Codes
  await db.reasonCode.createMany({
    data: [
      { code: "out_of_stock", label: "Out of Stock", category: "DISPATCH", description: "Insufficient cold-room inventory at dispatch cutoff." },
      { code: "damaged", label: "Damaged in Handling", category: "DISPATCH", description: "Pack leakage or crate damage during loading/transit." },
      { code: "over_dispatch", label: "Over Dispatch", category: "DISPATCH", description: "More packs loaded than intended T-2 plan snapshot." },
      { code: "sku_substitution", label: "SKU Substitution", category: "DISPATCH", description: "Alternate pack size/SKU dispatched with approval." },
      { code: "post_cutoff_change", label: "Post-Cutoff Change", category: "PLAN", description: "Order change received after T-2 distribution plan freeze." },
      { code: "late_rejection", label: "Late Rejection", category: "SALES", description: "Destination rejected stock upon late arrival." },
      { code: "near_expiry_rejection", label: "Near-Expiry Rejection", category: "SALES", description: "Stock rejected due to remaining shelf-life threshold." },
      { code: "customer_return", label: "Customer Return", category: "RETURN", description: "Returned after initial delivery confirmation." },
      { code: "held_at_destination", label: "Held at Destination", category: "SALES", description: "Stock physically at destination, pending point-of-sale." },
      { code: "return_pending", label: "Return Pending", category: "SALES", description: "Return initiated by destination, pickup in progress." },
    ],
  });

  // 3. Locations
  const locationsData = [
    { code: "PLANT-HYD-01", name: "Shadnagar Processing Plant", type: "PLANT", isExternal: false, city: "Shadnagar", lat: 17.0725, lng: 78.2094 },
    { code: "DC-HYD-W", name: "Gachibowli West DC", type: "DC", isExternal: false, city: "Hyderabad", lat: 17.4401, lng: 78.3489 },
    { code: "DC-HYD-E", name: "Uppal East DC", type: "DC", isExternal: false, city: "Hyderabad", lat: 17.4058, lng: 78.5591 },
    { code: "SITE-MDH", name: "Madhapur Milk Site", type: "SITE", isExternal: false, city: "Hyderabad", lat: 17.4483, lng: 78.3915 },
    { code: "SITE-KUK", name: "Kukatpally Chilling Site", type: "SITE", isExternal: false, city: "Hyderabad", lat: 17.4948, lng: 78.3996 },
    { code: "SITE-BNJ", name: "Banjara Hills Site", type: "SITE", isExternal: false, city: "Hyderabad", lat: 17.4156, lng: 78.4347 },
    { code: "HUB-SEC", name: "Secunderabad Cross-Dock Hub", type: "HUB", isExternal: false, city: "Secunderabad", lat: 17.4399, lng: 78.4983 },
    { code: "HUB-LBN", name: "LB Nagar Cross-Dock Hub", type: "HUB", isExternal: false, city: "Hyderabad", lat: 17.3457, lng: 78.5522 },
    { code: "SITE-KND", name: "Kondapur Dispatch Site", type: "SITE", isExternal: false, city: "Hyderabad", lat: 17.4600, lng: 78.3578 },
    { code: "DEST-BLK-01", name: "QuickCart Dark Store — Madhapur", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4525, lng: 78.3821 },
    { code: "DEST-BLK-02", name: "QuickCart Dark Store — Jubilee", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4319, lng: 78.4073 },
    { code: "DEST-ZPT-01", name: "SwiftBasket Hub — Kondapur", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4698, lng: 78.3612 },
    { code: "DEST-ZPT-02", name: "SwiftBasket Hub — Banjara", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4112, lng: 78.4480 },
    { code: "DEST-MTR-01", name: "FreshMart Retail — Miyapur", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4968, lng: 78.3614 },
    { code: "DEST-MTR-02", name: "FreshMart Retail — Kukatpally", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4849, lng: 78.4138 },
    { code: "DEST-RAT-01", name: "Heritage Grocer — Begumpet", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4447, lng: 78.4664 },
    { code: "DEST-AGT-01", name: "City Agent Point — Uppal", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.3984, lng: 78.5679 },
    { code: "DEST-AGT-02", name: "City Agent Point — LB Nagar", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.3502, lng: 78.5450 },
    { code: "DEST-D2C-01", name: "D2C Cluster — Financial District", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4177, lng: 78.3388 },
    { code: "DEST-B2B-01", name: "Deccan Hospitality Kitchen", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4239, lng: 78.4738 },
    { code: "DEST-3PL-01", name: "SouthCold 3P Store — Tarnaka", type: "DESTINATION", isExternal: true, city: "Hyderabad", lat: 17.4282, lng: 78.5321 },
  ];

  const locMap = new Map<string, string>();
  for (const loc of locationsData) {
    const created = await db.location.create({ data: loc });
    locMap.set(loc.code, created.id);
  }
  const L = (code: string) => locMap.get(code)!;

  // 4. Parties (NO distributors; AGENT is only a customer type)
  const partiesData = [
    { code: "PTY-BLK", name: "QuickCart Dark Stores", type: "THIRD_PARTY", channel: "B2B Portal", contactName: "Rohan Desai" },
    { code: "PTY-ZPT", name: "SwiftBasket Hyperlocal", type: "THIRD_PARTY", channel: "WhatsApp PO", contactName: "Neha Kulkarni" },
    { code: "PTY-MTR", name: "FreshMart Supermarkets", type: "RETAIL", channel: "Email PO", contactName: "Suresh Babu" },
    { code: "PTY-RAT", name: "Heritage Grocer Chain", type: "RETAIL", channel: "Email PO", contactName: "Prakash Rao" },
    { code: "PTY-AGT1", name: "Srinivas Rao (Agent)", type: "AGENT", channel: "Agent App", contactName: "Srinivas Rao" },
    { code: "PTY-AGT2", name: "Lakshmi Devi (Agent)", type: "AGENT", channel: "Agent App", contactName: "Lakshmi Devi" },
    { code: "PTY-D2C", name: "Sid's Farm D2C Subscriptions", type: "D2C", channel: "D2C App", contactName: "D2C Ops Desk" },
    { code: "PTY-B2B1", name: "Deccan Hospitality Group", type: "B2B", channel: "Email PO", contactName: "Arjun Menon" },
    { code: "PTY-B2B2", name: "BrewCraft Cafes", type: "B2B", channel: "WhatsApp PO", contactName: "Priya Sharma" },
    { code: "PTY-3PL", name: "SouthCold Retail Partners", type: "THIRD_PARTY", channel: "B2B Portal", contactName: "Vikram Reddy" },
  ];

  const partyMap = new Map<string, string>();
  for (const p of partiesData) {
    const created = await db.party.create({ data: p });
    partyMap.set(p.code, created.id);
  }
  const P = (code: string) => partyMap.get(code)!;

  for (const [pCode, lCode, isPrimary] of [
    ["PTY-BLK", "DEST-BLK-01", true],
    ["PTY-BLK", "DEST-BLK-02", false],
    ["PTY-ZPT", "DEST-ZPT-01", true],
    ["PTY-ZPT", "DEST-ZPT-02", false],
    ["PTY-MTR", "DEST-MTR-01", true],
    ["PTY-MTR", "DEST-MTR-02", false],
    ["PTY-RAT", "DEST-RAT-01", true],
    ["PTY-AGT1", "DEST-AGT-01", true],
    ["PTY-AGT2", "DEST-AGT-02", true],
    ["PTY-D2C", "DEST-D2C-01", true],
    ["PTY-B2B1", "DEST-B2B-01", true],
    ["PTY-B2B2", "DEST-BLK-02", true],
    ["PTY-3PL", "DEST-3PL-01", true],
  ] as Array<[string, string, boolean]>) {
    await db.partyDestination.create({ data: { partyId: P(pCode), locationId: L(lCode), isPrimary } });
  }

  await db.partyAlias.createMany({
    data: [
      { alias: "QuickCart", partyId: P("PTY-BLK"), sourceSystem: "EXCEL" },
      { alias: "QC Dark Stores", partyId: P("PTY-BLK"), sourceSystem: "CSV" },
      { alias: "SwiftBasket", partyId: P("PTY-ZPT"), sourceSystem: "EXCEL" },
      { alias: "FreshMart", partyId: P("PTY-MTR"), sourceSystem: "EXCEL" },
      { alias: "Deccan Hosp", partyId: P("PTY-B2B1"), sourceSystem: "EMAIL" },
      { alias: "Srinivas Agent", partyId: P("PTY-AGT1"), sourceSystem: "AGENT_APP" },
    ],
  });

  // 5. SKUs
  const skusData = [
    { code: "SF-BM-500", name: "Farm Fresh Buffalo Milk 500ml", category: "Milk", packSizeMl: 500, unitPricePaise: 4800, gstRateBps: 0 },
    { code: "SF-BM-1000", name: "Farm Fresh Buffalo Milk 1L", category: "Milk", packSizeMl: 1000, unitPricePaise: 9400, gstRateBps: 0 },
    { code: "SF-CM-500", name: "A2 Desi Cow Milk 500ml", category: "Milk", packSizeMl: 500, unitPricePaise: 4500, gstRateBps: 0 },
    { code: "SF-CM-1000", name: "A2 Desi Cow Milk 1L", category: "Milk", packSizeMl: 1000, unitPricePaise: 8800, gstRateBps: 0 },
    { code: "SF-SM-500", name: "Skim Milk 500ml", category: "Milk", packSizeMl: 500, unitPricePaise: 3600, gstRateBps: 0 },
    { code: "SF-CURD-400", name: "Natural Cow Curd 400g", category: "Curd", packSizeMl: 400, unitPricePaise: 5200, gstRateBps: 0 },
    { code: "SF-BCURD-400", name: "Buffalo Curd 400g", category: "Curd", packSizeMl: 400, unitPricePaise: 5500, gstRateBps: 0 },
    { code: "SF-PNR-200", name: "Fresh Malai Paneer 200g", category: "Paneer", packSizeMl: 200, unitPricePaise: 11500, gstRateBps: 500 },
    { code: "SF-GHEE-500", name: "A2 Cow Ghee 500ml", category: "Ghee", packSizeMl: 500, unitPricePaise: 85000, gstRateBps: 1200 },
    { code: "SF-BTR-200", name: "Cultured White Butter 200g", category: "Butter", packSizeMl: 200, unitPricePaise: 14000, gstRateBps: 1200 },
    { code: "SF-BTMLK-200", name: "Spiced Buttermilk 200ml", category: "Beverage", packSizeMl: 200, unitPricePaise: 2500, gstRateBps: 500 },
    { code: "SF-LASSI-200", name: "Sweet Lassi 200ml", category: "Beverage", packSizeMl: 200, unitPricePaise: 3200, gstRateBps: 500 },
  ];

  const skuMap = new Map<string, { id: string; price: number }>();
  for (const s of skusData) {
    const created = await db.sku.create({ data: s });
    skuMap.set(s.code, { id: created.id, price: s.unitPricePaise });
  }
  const S = (code: string) => skuMap.get(code)!;

  await db.skuAlias.createMany({
    data: [
      { alias: "BUFF-500", skuId: S("SF-BM-500").id, sourceSystem: "EXCEL" },
      { alias: "COW-A2-500", skuId: S("SF-CM-500").id, sourceSystem: "EXCEL" },
      { alias: "PANEER-200", skuId: S("SF-PNR-200").id, sourceSystem: "CSV" },
      { alias: "GHEE-500", skuId: S("SF-GHEE-500").id, sourceSystem: "EXCEL" },
      { alias: "CURD-400", skuId: S("SF-CURD-400").id, sourceSystem: "CSV" },
    ],
  });

  async function createOrder(opts: {
    po: string;
    date: string;
    party: string;
    dest: string;
    sku: string;
    qty: number;
    source?: string;
    scenario?: string;
    notes?: string;
    closeTimeIso?: string;
    hasDuplicateRef?: boolean;
    hasAmbiguousRef?: boolean;
  }) {
    const ol = await db.orderLine.create({
      data: {
        poNumber: opts.po,
        lineNumber: 1,
        deliveryDate: opts.date,
        partyId: P(opts.party),
        destinationId: L(opts.dest),
        skuId: S(opts.sku).id,
        orderedQtyPacks: opts.qty,
        sourceSystem: opts.source || "OMS_DEMO",
        docType: "PO_LINE",
        externalRef: opts.po,
        scenarioTag: opts.scenario,
        notes: opts.notes,
        closeTimeIso: opts.closeTimeIso,
        hasDuplicateRef: opts.hasDuplicateRef || false,
        hasAmbiguousRef: opts.hasAmbiguousRef || false,
      },
    });
    const pv = await db.planVersion.create({
      data: {
        orderLineId: ol.id,
        versionNumber: 1,
        intendedQtyPacks: opts.qty,
        reason: null,
        approvedAt: new Date(`${opts.date}T08:00:00+05:30`),
        approvedBy: "T-2 Plan Freeze",
        isSnapshot: true,
      },
    });
    await db.evidence.create({
      data: {
        orderLineId: ol.id,
        entityType: "PLAN_VERSION",
        entityId: pv.id,
        boundary: "PLAN",
        qtyPacks: opts.qty,
        summary: `Approved T-2 plan snapshot v1: ${opts.qty} packs`,
        sourceRef: `${opts.po}-PV1`,
      },
    });
    return ol;
  }

  // Scenario A
  const olA = await createOrder({ po: "PO-A-500", date: "2026-12-15", party: "PTY-BLK", dest: "DEST-BLK-01", sku: "SF-BM-500", qty: 500, scenario: "A" });
  const mA = await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-W"), toLocationId: L("DEST-BLK-01"), skuId: S("SF-BM-500").id, orderLineId: olA.id, plannedQtyPacks: 500, dispatchedQtyPacks: 500, movementDate: "2026-12-15", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-A-001", transactionRef: "TXN-A-500" } });
  await db.evidence.create({ data: { orderLineId: olA.id, entityType: "MOVEMENT", entityId: mA.id, boundary: "DISPATCH", qtyPacks: 500, summary: "Outward delivery: 500 packs", sourceRef: "DISP-A-001" } });
  const sA = await db.sale.create({ data: { orderLineId: olA.id, partyId: P("PTY-BLK"), destinationId: L("DEST-BLK-01"), skuId: S("SF-BM-500").id, soldQtyPacks: 500, saleDate: "2026-12-15", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-A-001" } });
  await db.evidence.create({ data: { orderLineId: olA.id, entityType: "SALE", entityId: sA.id, boundary: "SALES", qtyPacks: 500, summary: "Sales confirmation: 500 packs", sourceRef: "SALE-A-001" } });
  const invA = await db.invoice.create({ data: { invoiceNumber: "INV-A-001", partyId: P("PTY-BLK"), orderLineId: olA.id, movementId: mA.id, invoicedQtyPacks: 500, invoiceDate: "2026-12-15", preTaxPaise: 500 * 4800, gstPaise: 0, totalPaise: 500 * 4800, basis: "ORDERED_QTY", sourceSystem: "OMS_DEMO", externalRef: "INV-A-001", transactionRef: "TXN-A-500" } });
  await db.receiverConfirmation.create({ data: { orderLineId: olA.id, invoiceId: invA.id, movementId: mA.id, partyId: P("PTY-BLK"), receivedQtyPacks: 500, acknowledgementStatus: "CONFIRMED", confirmedDate: "2026-12-15", confirmedBy: "Rohan Desai (QuickCart)", transactionRef: "TXN-A-500", sourceChannel: "MANUAL", externalRef: "RC-A-001" } });
  const payA = await db.payment.create({ data: { paymentRef: "PAY-A-001", partyId: P("PTY-BLK"), paymentDate: "2026-12-16", amountPaise: 500 * 4800, mode: "NEFT", sourceSystem: "BANK_CSV", externalRef: "PAY-A-001" } });
  await db.paymentAllocation.create({ data: { paymentId: payA.id, invoiceId: invA.id, allocatedPaise: 500 * 4800 } });

  // Scenario B
  const olB = await createOrder({ po: "PO-B-1000", date: "2026-12-15", party: "PTY-ZPT", dest: "DEST-ZPT-01", sku: "SF-CM-500", qty: 1000, scenario: "B" });
  const mB = await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-W"), toLocationId: L("DEST-ZPT-01"), skuId: S("SF-CM-500").id, orderLineId: olB.id, plannedQtyPacks: 1000, dispatchedQtyPacks: 995, movementDate: "2026-12-15", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-B-001" } });
  await db.evidence.createMany({
    data: [
      { orderLineId: olB.id, entityType: "MOVEMENT", entityId: mB.id, boundary: "DISPATCH", qtyPacks: 3, reasonCode: "out_of_stock", summary: "3 packs out_of_stock at DC-HYD-W", sourceRef: "DISP-B-001" },
      { orderLineId: olB.id, entityType: "MOVEMENT", entityId: mB.id, boundary: "DISPATCH", qtyPacks: 2, reasonCode: "damaged", summary: "2 packs damaged during loading", sourceRef: "DISP-B-001" },
    ],
  });
  await db.sale.create({ data: { orderLineId: olB.id, partyId: P("PTY-ZPT"), destinationId: L("DEST-ZPT-01"), skuId: S("SF-CM-500").id, soldQtyPacks: 995, saleDate: "2026-12-15", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-B-001" } });
  const invB = await db.invoice.create({ data: { invoiceNumber: "INV-B-001", partyId: P("PTY-ZPT"), orderLineId: olB.id, invoiceDate: "2026-12-15", preTaxPaise: 1000 * 4500, gstPaise: 0, totalPaise: 1000 * 4500, basis: "ORDERED_QTY", sourceSystem: "OMS_DEMO", externalRef: "INV-B-001" } });
  await db.shortSupplyAdjustment.create({ data: { invoiceId: invB.id, orderLineId: olB.id, adjustmentQtyPacks: 5, adjustmentPaise: 5 * 4500, reasonCode: "out_of_stock" } });
  const payB = await db.payment.create({ data: { paymentRef: "PAY-B-001", partyId: P("PTY-ZPT"), paymentDate: "2026-12-16", amountPaise: 995 * 4500, mode: "RTGS", sourceSystem: "BANK_CSV", externalRef: "PAY-B-001" } });
  await db.paymentAllocation.create({ data: { paymentId: payB.id, invoiceId: invB.id, allocatedPaise: 995 * 4500 } });

  // Scenario C
  const olC = await createOrder({ po: "PO-C-995", date: "2026-12-16", party: "PTY-MTR", dest: "DEST-MTR-01", sku: "SF-BM-1000", qty: 995, scenario: "C" });
  await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-W"), toLocationId: L("DEST-MTR-01"), skuId: S("SF-BM-1000").id, orderLineId: olC.id, plannedQtyPacks: 995, dispatchedQtyPacks: 995, movementDate: "2026-12-16", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-C-001" } });
  await db.sale.create({ data: { orderLineId: olC.id, partyId: P("PTY-MTR"), destinationId: L("DEST-MTR-01"), skuId: S("SF-BM-1000").id, soldQtyPacks: 990, saleDate: "2026-12-16", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-C-001" } });
  await db.invoice.create({ data: { invoiceNumber: "INV-C-001", partyId: P("PTY-MTR"), orderLineId: olC.id, invoiceDate: "2026-12-16", preTaxPaise: 995 * 9400, gstPaise: 0, totalPaise: 995 * 9400, basis: "ORDERED_QTY", sourceSystem: "OMS_DEMO", externalRef: "INV-C-001" } });

  // Scenario D
  const olD = await createOrder({ po: "PO-D-50K", date: "2026-12-16", party: "PTY-RAT", dest: "DEST-RAT-01", sku: "SF-BTR-200", qty: 357, scenario: "D" });
  await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-E"), toLocationId: L("DEST-RAT-01"), skuId: S("SF-BTR-200").id, orderLineId: olD.id, plannedQtyPacks: 357, dispatchedQtyPacks: 357, movementDate: "2026-12-16", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-D-001" } });
  await db.sale.create({ data: { orderLineId: olD.id, partyId: P("PTY-RAT"), destinationId: L("DEST-RAT-01"), skuId: S("SF-BTR-200").id, soldQtyPacks: 357, saleDate: "2026-12-16", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-D-001" } });
  const invD = await db.invoice.create({ data: { invoiceNumber: "INV-D-50K", partyId: P("PTY-RAT"), orderLineId: olD.id, invoiceDate: "2026-12-16", preTaxPaise: 4464300, gstPaise: 535700, totalPaise: 5000000, basis: "ORDERED_QTY", sourceSystem: "OMS_DEMO", externalRef: "INV-D-50K" } });
  const payD = await db.payment.create({ data: { paymentRef: "PAY-D-40K", partyId: P("PTY-RAT"), paymentDate: "2026-12-17", amountPaise: 4000000, mode: "NEFT", sourceSystem: "BANK_CSV", externalRef: "PAY-D-40K" } });
  await db.paymentAllocation.create({ data: { paymentId: payD.id, invoiceId: invD.id, allocatedPaise: 4000000 } });

  // Scenario E
  const olE = await createOrder({ po: "PO-E-1000", date: "2026-12-19", party: "PTY-BLK", dest: "DEST-BLK-02", sku: "SF-CURD-400", qty: 1000, scenario: "E", closeTimeIso: "2099-12-31T23:59:59+05:30" });
  await db.movement.createMany({
    data: [
      { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-W"), toLocationId: L("DEST-BLK-02"), skuId: S("SF-CURD-400").id, orderLineId: olE.id, plannedQtyPacks: 600, dispatchedQtyPacks: 600, movementDate: "2026-12-19", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-E-001" },
      { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-W"), toLocationId: L("DEST-BLK-02"), skuId: S("SF-CURD-400").id, orderLineId: olE.id, plannedQtyPacks: 300, dispatchedQtyPacks: 300, movementDate: "2026-12-19", sourceSystem: "API_SIMULATED", docType: "DISPATCH", externalRef: "DISP-E-002" },
    ],
  });

  // Scenario F
  await db.movement.createMany({
    data: [
      { movementType: "INTERNAL_TRANSFER", fromLocationId: L("PLANT-HYD-01"), toLocationId: L("DC-HYD-W"), skuId: S("SF-BM-500").id, plannedQtyPacks: 100, dispatchedQtyPacks: 100, movementDate: "2026-12-17", sourceSystem: "OMS_DEMO", docType: "INTERNAL_MOVE", externalRef: "INT-F-001" },
      { movementType: "INTERNAL_TRANSFER", fromLocationId: L("DC-HYD-W"), toLocationId: L("SITE-MDH"), skuId: S("SF-BM-500").id, plannedQtyPacks: 100, dispatchedQtyPacks: 100, movementDate: "2026-12-17", sourceSystem: "OMS_DEMO", docType: "INTERNAL_MOVE", externalRef: "INT-F-002" },
    ],
  });

  // Scenario G
  const olG = await createOrder({ po: "PO-G-DUP", date: "2026-12-17", party: "PTY-MTR", dest: "DEST-MTR-02", sku: "SF-SM-500", qty: 250, scenario: "G", hasDuplicateRef: true });
  await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-W"), toLocationId: L("DEST-MTR-02"), skuId: S("SF-SM-500").id, orderLineId: olG.id, plannedQtyPacks: 250, dispatchedQtyPacks: 250, movementDate: "2026-12-17", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-G-001" } });
  await db.sale.create({ data: { orderLineId: olG.id, partyId: P("PTY-MTR"), destinationId: L("DEST-MTR-02"), skuId: S("SF-SM-500").id, soldQtyPacks: 250, saleDate: "2026-12-17", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-G-001" } });
  const dupHash = crypto.createHash("sha256").update("scenario-g-duplicate-upload-csv").digest("hex");
  const batchG1 = await db.importBatch.create({ data: { sourceChannel: "CSV", docType: "DISPATCH", fileName: "inventory_exchange_2026-12-17.csv", fileHash: dupHash, totalRows: 2, acceptedRows: 2, status: "COMPLETED", uploadedBy: "Karthik Nair" } });
  await db.importRow.create({ data: { batchId: batchG1.id, rowNumber: 1, rawJson: JSON.stringify({ externalRef: "DISP-G-001" }), status: "ACCEPTED", externalRef: "DISP-G-001" } });
  await db.importBatch.create({ data: { sourceChannel: "CSV", docType: "DISPATCH", fileName: "inventory_exchange_2026-12-17_copy.csv", fileHash: dupHash, totalRows: 2, duplicateRows: 2, status: "DUPLICATE_FILE", uploadedBy: "Karthik Nair" } });

  // Scenario H
  const olH = await createOrder({ po: "PO-H-20K", date: "2026-12-17", party: "PTY-B2B1", dest: "DEST-B2B-01", sku: "SF-PNR-200", qty: 165, scenario: "H" });
  await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-E"), toLocationId: L("DEST-B2B-01"), skuId: S("SF-PNR-200").id, orderLineId: olH.id, plannedQtyPacks: 165, dispatchedQtyPacks: 165, movementDate: "2026-12-17", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-H-001" } });
  await db.sale.create({ data: { orderLineId: olH.id, partyId: P("PTY-B2B1"), destinationId: L("DEST-B2B-01"), skuId: S("SF-PNR-200").id, soldQtyPacks: 165, saleDate: "2026-12-17", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-H-001" } });
  const invH = await db.invoice.create({ data: { invoiceNumber: "INV-H-20K", partyId: P("PTY-B2B1"), orderLineId: olH.id, invoiceDate: "2026-12-17", preTaxPaise: 1904800, gstPaise: 95200, totalPaise: 2000000, basis: "ORDERED_QTY", sourceSystem: "OMS_DEMO", externalRef: "INV-H-20K" } });
  const payH1 = await db.payment.create({ data: { paymentRef: "PAY-H-10K", partyId: P("PTY-B2B1"), paymentDate: "2026-12-18", amountPaise: 1000000, mode: "UPI", sourceSystem: "MANUAL", externalRef: "PAY-H-10K" } });
  const payH2 = await db.payment.create({ data: { paymentRef: "PAY-H-5K", partyId: P("PTY-B2B1"), paymentDate: "2026-12-19", amountPaise: 500000, mode: "NEFT", sourceSystem: "MANUAL", externalRef: "PAY-H-5K" } });
  await db.paymentAllocation.createMany({ data: [{ paymentId: payH1.id, invoiceId: invH.id, allocatedPaise: 1000000 }, { paymentId: payH2.id, invoiceId: invH.id, allocatedPaise: 500000 }] });

  // Scenario I
  const olI1 = await createOrder({ po: "PO-I1-18K", date: "2026-12-18", party: "PTY-3PL", dest: "DEST-3PL-01", sku: "SF-GHEE-500", qty: 19, scenario: "I" });
  const olI2 = await createOrder({ po: "PO-I2-12K", date: "2026-12-18", party: "PTY-3PL", dest: "DEST-3PL-01", sku: "SF-BCURD-400", qty: 218, scenario: "I" });
  await db.movement.createMany({
    data: [
      { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-E"), toLocationId: L("DEST-3PL-01"), skuId: S("SF-GHEE-500").id, orderLineId: olI1.id, plannedQtyPacks: 19, dispatchedQtyPacks: 19, movementDate: "2026-12-18", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-I1-001" },
      { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-E"), toLocationId: L("DEST-3PL-01"), skuId: S("SF-BCURD-400").id, orderLineId: olI2.id, plannedQtyPacks: 218, dispatchedQtyPacks: 218, movementDate: "2026-12-18", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-I2-001" },
    ],
  });
  await db.sale.createMany({
    data: [
      { orderLineId: olI1.id, partyId: P("PTY-3PL"), destinationId: L("DEST-3PL-01"), skuId: S("SF-GHEE-500").id, soldQtyPacks: 19, saleDate: "2026-12-18", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-I1-001" },
      { orderLineId: olI2.id, partyId: P("PTY-3PL"), destinationId: L("DEST-3PL-01"), skuId: S("SF-BCURD-400").id, soldQtyPacks: 218, saleDate: "2026-12-18", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-I2-001" },
    ],
  });
  const invI1 = await db.invoice.create({ data: { invoiceNumber: "INV-I1-18K", partyId: P("PTY-3PL"), orderLineId: olI1.id, invoiceDate: "2026-12-18", preTaxPaise: 1607100, gstPaise: 192900, totalPaise: 1800000, basis: "ORDERED_QTY", sourceSystem: "OMS_DEMO", externalRef: "INV-I1-18K" } });
  const invI2 = await db.invoice.create({ data: { invoiceNumber: "INV-I2-12K", partyId: P("PTY-3PL"), orderLineId: olI2.id, invoiceDate: "2026-12-18", preTaxPaise: 1200000, gstPaise: 0, totalPaise: 1200000, basis: "ORDERED_QTY", sourceSystem: "OMS_DEMO", externalRef: "INV-I2-12K" } });
  const payI = await db.payment.create({ data: { paymentRef: "PAY-I-30K", partyId: P("PTY-3PL"), paymentDate: "2026-12-19", amountPaise: 3000000, mode: "RTGS", sourceSystem: "BANK_CSV", externalRef: "PAY-I-30K" } });
  await db.paymentAllocation.createMany({ data: [{ paymentId: payI.id, invoiceId: invI1.id, allocatedPaise: 1800000 }, { paymentId: payI.id, invoiceId: invI2.id, allocatedPaise: 1200000 }] });

  // Scenario J
  const olJ = await createOrder({ po: "PO-J-RET", date: "2026-12-18", party: "PTY-AGT1", dest: "DEST-AGT-01", sku: "SF-LASSI-200", qty: 300, scenario: "J" });
  await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-E"), toLocationId: L("DEST-AGT-01"), skuId: S("SF-LASSI-200").id, orderLineId: olJ.id, plannedQtyPacks: 300, dispatchedQtyPacks: 300, movementDate: "2026-12-18", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-J-001" } });
  const retJ = await db.movement.create({ data: { movementType: "RETURN", fromLocationId: L("DEST-AGT-01"), toLocationId: L("DC-HYD-E"), skuId: S("SF-LASSI-200").id, orderLineId: olJ.id, plannedQtyPacks: 0, dispatchedQtyPacks: 15, movementDate: "2026-12-19", reasonCode: "customer_return", sourceSystem: "MANUAL", docType: "RETURN", externalRef: "RET-J-001" } });
  await db.evidence.create({ data: { orderLineId: olJ.id, entityType: "MOVEMENT", entityId: retJ.id, boundary: "RETURN", qtyPacks: 15, reasonCode: "customer_return", summary: "Customer return of 15 packs", sourceRef: "RET-J-001" } });
  await db.sale.create({ data: { orderLineId: olJ.id, partyId: P("PTY-AGT1"), destinationId: L("DEST-AGT-01"), skuId: S("SF-LASSI-200").id, soldQtyPacks: 285, saleDate: "2026-12-18", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-J-001" } });

  // Scenario K
  const olK = await createOrder({ po: "PO-K-IDEMP", date: "2026-12-18", party: "PTY-ZPT", dest: "DEST-ZPT-02", sku: "SF-CM-1000", qty: 200, scenario: "K" });
  await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-W"), toLocationId: L("DEST-ZPT-02"), skuId: S("SF-CM-1000").id, orderLineId: olK.id, plannedQtyPacks: 200, dispatchedQtyPacks: 200, movementDate: "2026-12-18", sourceSystem: "HYBRID_UNIFIED", docType: "DISPATCH", externalRef: "DISP-K-001" } });
  const bK = await db.importBatch.create({ data: { sourceChannel: "API_SIMULATED", docType: "DISPATCH", fileName: "api-connector-sync-k", totalRows: 3, acceptedRows: 1, duplicateRows: 2, status: "COMPLETED", uploadedBy: "System (Simulated API)" } });
  await db.importRow.createMany({
    data: [
      { batchId: bK.id, rowNumber: 1, rawJson: JSON.stringify({ channel: "EXCEL", externalRef: "DISP-K-001" }), status: "ACCEPTED", externalRef: "DISP-K-001" },
      { batchId: bK.id, rowNumber: 2, rawJson: JSON.stringify({ channel: "MANUAL", externalRef: "DISP-K-001" }), status: "DUPLICATE", errorMessage: "Idempotent match", externalRef: "DISP-K-001" },
      { batchId: bK.id, rowNumber: 3, rawJson: JSON.stringify({ channel: "API_SIMULATED", externalRef: "DISP-K-001" }), status: "DUPLICATE", errorMessage: "Idempotent match", externalRef: "DISP-K-001" },
    ],
  });
  await db.sale.create({ data: { orderLineId: olK.id, partyId: P("PTY-ZPT"), destinationId: L("DEST-ZPT-02"), skuId: S("SF-CM-1000").id, soldQtyPacks: 200, saleDate: "2026-12-18", sourceSystem: "EXCEL", docType: "SALE", externalRef: "SALE-K-001" } });

  // Scenario L
  const olL = await createOrder({ po: "PO-L-POST", date: "2026-12-18", party: "PTY-D2C", dest: "DEST-D2C-01", sku: "SF-CM-500", qty: 400, scenario: "L" });
  const pvL2 = await db.planVersion.create({ data: { orderLineId: olL.id, versionNumber: 2, intendedQtyPacks: 450, reason: "post_cutoff_change", approvedAt: new Date("2026-12-18T11:30:00+05:30"), approvedBy: "Ananya Rao", isSnapshot: true } });
  await db.evidence.create({ data: { orderLineId: olL.id, entityType: "PLAN_VERSION", entityId: pvL2.id, boundary: "PLAN", qtyPacks: 50, reasonCode: "post_cutoff_change", summary: "Post-cutoff plan change v2: +50 packs", sourceRef: "PO-L-POST-PV2" } });
  await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L("DC-HYD-W"), toLocationId: L("DEST-D2C-01"), skuId: S("SF-CM-500").id, orderLineId: olL.id, plannedQtyPacks: 450, dispatchedQtyPacks: 450, movementDate: "2026-12-18", sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: "DISP-L-001" } });
  await db.sale.create({ data: { orderLineId: olL.id, partyId: P("PTY-D2C"), destinationId: L("DEST-D2C-01"), skuId: S("SF-CM-500").id, soldQtyPacks: 450, saleDate: "2026-12-18", sourceSystem: "D2C_APP", docType: "SALE", externalRef: "SALE-L-001" } });

  // Scenario M: Supplier-to-Receiver Discrepancy (Invoice 100, Dispatched 100, Customer reports 90 received + Email complaint)
  const olM = await createOrder({
    po: "PO-M-100",
    date: "2026-12-19",
    party: "PTY-B2B1",
    dest: "DEST-B2B-01",
    sku: "SF-BM-1000",
    qty: 100,
    scenario: "M",
    notes: "Scenario M: Invoice 100, Dispatched 100, Customer reports receiving 90 (10-unit discrepancy).",
  });
  await db.orderLine.update({ where: { id: olM.id }, data: { transactionRef: "TXN-M-100" } });
  const mM = await db.movement.create({
    data: {
      movementType: "OUTWARD_DELIVERY",
      fromLocationId: L("DC-HYD-E"),
      toLocationId: L("DEST-B2B-01"),
      skuId: S("SF-BM-1000").id,
      orderLineId: olM.id,
      plannedQtyPacks: 100,
      dispatchedQtyPacks: 100,
      movementDate: "2026-12-19",
      sourceSystem: "EXCEL",
      docType: "DISPATCH",
      externalRef: "DISP-M-100",
      transactionRef: "TXN-M-100",
    },
  });
  const invM = await db.invoice.create({
    data: {
      invoiceNumber: "INV-M-100",
      partyId: P("PTY-B2B1"),
      orderLineId: olM.id,
      movementId: mM.id,
      invoicedQtyPacks: 100,
      invoiceDate: "2026-12-19",
      preTaxPaise: 100 * 9400,
      gstPaise: 0,
      totalPaise: 100 * 9400,
      basis: "ORDERED_QTY",
      sourceSystem: "OMS_DEMO",
      externalRef: "INV-M-100",
      transactionRef: "TXN-M-100",
    },
  });
  await db.receiverConfirmation.create({
    data: {
      orderLineId: olM.id,
      invoiceId: invM.id,
      movementId: mM.id,
      partyId: P("PTY-B2B1"),
      receivedQtyPacks: 90,
      acknowledgementStatus: "SHORTAGE_REPORTED",
      confirmedDate: "2026-12-19",
      confirmedBy: "Arjun Menon (Deccan Hospitality)",
      transactionRef: "TXN-M-100",
      sourceChannel: "EMAIL_LOG",
      externalRef: "RC-M-100",
      notes: "Customer signed POD for 90 packs; 10 packs missing on arrival.",
    },
  });
  await db.customerComplaint.create({
    data: {
      orderLineId: olM.id,
      invoiceId: invM.id,
      movementId: mM.id,
      partyId: P("PTY-B2B1"),
      subject: "Short receipt on INV-M-100 / PO-M-100 (10 packs short)",
      channel: "EMAIL",
      senderEmail: "receiving@deccanhospitality.demo",
      reportedShortagePacks: 10,
      description: "Received 90 packs of SF-BM-1000 against invoice INV-M-100 for 100 packs. Requesting investigation / credit.",
      evidenceRef: "EMAIL-20261219-M100",
      status: "LINKED",
      transactionRef: "TXN-M-100",
      createdBy: "Karthik Nair",
    },
  });

  // Extra orders (~31 total)
  const extraOrders = [
    { po: "PO-X-01", date: "2026-12-15", party: "PTY-D2C", dest: "DEST-D2C-01", sku: "SF-BM-500", qty: 420, dc: "DC-HYD-W", disp: 420, sold: 420, paid: true },
    { po: "PO-X-02", date: "2026-12-15", party: "PTY-AGT1", dest: "DEST-AGT-01", sku: "SF-CM-500", qty: 180, dc: "DC-HYD-E", disp: 180, sold: 180, paid: true },
    { po: "PO-X-03", date: "2026-12-15", party: "PTY-AGT2", dest: "DEST-AGT-02", sku: "SF-BM-1000", qty: 150, dc: "DC-HYD-E", disp: 145, sold: 145, reason: "out_of_stock", paid: true },
    { po: "PO-X-04", date: "2026-12-15", party: "PTY-B2B2", dest: "DEST-BLK-02", sku: "SF-BTMLK-200", qty: 240, dc: "DC-HYD-W", disp: 240, sold: 235, reason: "near_expiry_rejection", paid: true },
    { po: "PO-X-05", date: "2026-12-16", party: "PTY-BLK", dest: "DEST-BLK-01", sku: "SF-PNR-200", qty: 120, dc: "DC-HYD-W", disp: 120, sold: 120, paid: true },
    { po: "PO-X-06", date: "2026-12-16", party: "PTY-ZPT", dest: "DEST-ZPT-01", sku: "SF-CURD-400", qty: 300, dc: "DC-HYD-W", disp: 300, sold: 294, paid: false },
    { po: "PO-X-07", date: "2026-12-16", party: "PTY-AGT2", dest: "DEST-AGT-02", sku: "SF-CM-1000", qty: 200, dc: "DC-HYD-E", disp: 200, sold: 200, paid: true },
    { po: "PO-X-08", date: "2026-12-16", party: "PTY-D2C", dest: "DEST-D2C-01", sku: "SF-SM-500", qty: 260, dc: "DC-HYD-W", disp: 260, sold: 260, paid: true },
    { po: "PO-X-09", date: "2026-12-17", party: "PTY-BLK", dest: "DEST-BLK-02", sku: "SF-BM-500", qty: 380, dc: "DC-HYD-W", disp: 372, sold: 372, reason: "damaged", paid: true },
    { po: "PO-X-10", date: "2026-12-17", party: "PTY-RAT", dest: "DEST-RAT-01", sku: "SF-GHEE-500", qty: 25, dc: "DC-HYD-E", disp: 25, sold: 25, paid: true },
    { po: "PO-X-11", date: "2026-12-17", party: "PTY-ZPT", dest: "DEST-ZPT-02", sku: "SF-LASSI-200", qty: 280, dc: "DC-HYD-W", disp: 280, sold: 270, reason: "held_at_destination", paid: true },
    { po: "PO-X-12", date: "2026-12-17", party: "PTY-B2B2", dest: "DEST-BLK-02", sku: "SF-BM-1000", qty: 140, dc: "DC-HYD-W", disp: 140, sold: 140, paid: true },
    { po: "PO-X-13", date: "2026-12-18", party: "PTY-MTR", dest: "DEST-MTR-01", sku: "SF-BCURD-400", qty: 220, dc: "DC-HYD-W", disp: 215, sold: 215, reason: "out_of_stock", paid: true },
    { po: "PO-X-14", date: "2026-12-18", party: "PTY-RAT", dest: "DEST-RAT-01", sku: "SF-CURD-400", qty: 190, dc: "DC-HYD-E", disp: 190, sold: 190, paid: false },
    { po: "PO-X-15", date: "2026-12-18", party: "PTY-AGT2", dest: "DEST-AGT-02", sku: "SF-BTMLK-200", qty: 320, dc: "DC-HYD-E", disp: 320, sold: 320, paid: true },
    { po: "PO-X-16", date: "2026-12-19", party: "PTY-BLK", dest: "DEST-BLK-01", sku: "SF-CM-500", qty: 460, dc: "DC-HYD-W", disp: 460, sold: 460, paid: true },
    { po: "PO-X-17", date: "2026-12-19", party: "PTY-D2C", dest: "DEST-D2C-01", sku: "SF-BM-1000", qty: 310, dc: "DC-HYD-W", disp: 310, sold: 310, paid: true },
    { po: "PO-X-18", date: "2026-12-19", party: "PTY-MTR", dest: "DEST-MTR-02", sku: "SF-BTR-200", qty: 90, dc: "DC-HYD-W", disp: 90, sold: 90, paid: true },
    { po: "PO-X-19", date: "2026-12-19", party: "PTY-B2B1", dest: "DEST-B2B-01", sku: "SF-PNR-200", qty: 80, dc: "DC-HYD-E", disp: 80, sold: 76, reason: "late_rejection", paid: false },
  ];

  for (const x of extraOrders) {
    const ol = await createOrder({ po: x.po, date: x.date, party: x.party, dest: x.dest, sku: x.sku, qty: x.qty });
    const m = await db.movement.create({ data: { movementType: "OUTWARD_DELIVERY", fromLocationId: L(x.dc), toLocationId: L(x.dest), skuId: S(x.sku).id, orderLineId: ol.id, plannedQtyPacks: x.qty, dispatchedQtyPacks: x.disp, movementDate: x.date, sourceSystem: "EXCEL", docType: "DISPATCH", externalRef: `DISP-${x.po}` } });
    if (x.disp !== x.qty && x.reason) {
      await db.evidence.create({ data: { orderLineId: ol.id, entityType: "MOVEMENT", entityId: m.id, boundary: "DISPATCH", qtyPacks: Math.abs(x.qty - x.disp), reasonCode: x.reason, summary: `Reason: ${x.reason}`, sourceRef: `DISP-${x.po}` } });
    }
    const s = await db.sale.create({ data: { orderLineId: ol.id, partyId: P(x.party), destinationId: L(x.dest), skuId: S(x.sku).id, soldQtyPacks: x.sold, saleDate: x.date, sourceSystem: "EXCEL", docType: "SALE", externalRef: `SALE-${x.po}` } });
    if (x.sold !== x.disp && x.reason) {
      await db.evidence.create({ data: { orderLineId: ol.id, entityType: "SALE", entityId: s.id, boundary: "SALES", qtyPacks: Math.abs(x.disp - x.sold), reasonCode: x.reason, summary: `Sales reason: ${x.reason}`, sourceRef: `SALE-${x.po}` } });
    }
    const invTotal = x.qty * S(x.sku).price;
    const inv = await db.invoice.create({ data: { invoiceNumber: `INV-${x.po}`, partyId: P(x.party), orderLineId: ol.id, invoiceDate: x.date, preTaxPaise: invTotal, gstPaise: 0, totalPaise: invTotal, basis: "ORDERED_QTY", sourceSystem: "OMS_DEMO", externalRef: `INV-${x.po}` } });
    if (x.paid) {
      const pay = await db.payment.create({ data: { paymentRef: `PAY-${x.po}`, partyId: P(x.party), paymentDate: x.date, amountPaise: invTotal, mode: "NEFT", sourceSystem: "BANK_CSV", externalRef: `PAY-${x.po}` } });
      await db.paymentAllocation.create({ data: { paymentId: pay.id, invoiceId: inv.id, allocatedPaise: invTotal } });
    }
  }

  const results = await recomputeAllRecon();
  await db.auditEvent.create({
    data: {
      entityType: "SYSTEM",
      entityId: "seed",
      action: "SEED_RESET",
      actorName: "System",
      actorRole: "ADMIN",
      reason: "Demo database reset",
      afterJson: JSON.stringify({ orderLines: results.length, scenarios: "A-L" }),
    },
  });

  return { orderLines: results.length };
}
