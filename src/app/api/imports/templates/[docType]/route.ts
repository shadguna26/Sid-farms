import { NextResponse } from "next/server";

const TEMPLATES: Record<string, string> = {
  dispatch: [
    "externalRef,poNumber,date,fromLocationCode,toLocationCode,skuCodeOrAlias,qtyPacks,movementType,reasonCode,reasonQtyPacks,vehicleRef,notes",
    "DISP-DEMO-101,PO-A-500,2026-12-19,DC-HYD-W,DEST-BLK-01,SF-BM-500,100,OUTWARD_DELIVERY,,,TS-09-UB-9999,Sample dispatch row",
    "DISP-DEMO-102,,2026-12-19,PLANT-HYD-01,DC-HYD-W,BUFF-500,50,INTERNAL_TRANSFER,,,TS-09-UB-1111,Internal bulk move (alias resolved)",
  ].join("\r\n"),
  sale: [
    "externalRef,poNumber,date,partyCodeOrAlias,toLocationCode,skuCodeOrAlias,qtyPacks,reasonCode,reasonQtyPacks,notes",
    "SALE-DEMO-101,PO-A-500,2026-12-19,QuickCart,DEST-BLK-01,SF-BM-500,100,,,Sample sales confirmation",
  ].join("\r\n"),
  payment: [
    "externalRef,date,partyCodeOrAlias,invoiceNumber,amountPaise,mode,notes",
    "PAY-DEMO-101,2026-12-19,PTY-RAT,INV-D-50K,1000000,NEFT,Balance payment ₹10,000 in paise",
  ].join("\r\n"),
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ docType: string }> }
) {
  const { docType } = await params;
  const key = docType.toLowerCase();
  const csv = TEMPLATES[key];
  if (!csv) {
    return NextResponse.json({ error: "Unknown template type." }, { status: 404 });
  }
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="dairyflow_${key}_template.csv"`,
    },
  });
}
