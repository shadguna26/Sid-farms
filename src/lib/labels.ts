/**
 * Single source of truth for plain-language UI labels and tooltips.
 * Original domain/technical terms are preserved in tooltips so everyone speaks the same language.
 */

export interface TermDef {
  label: string;
  original: string;
  help: string;
}

export const TERMS = {
  checks: {
    label: "Checks",
    original: "Reconciliation",
    help: "Compares planned vs sent vs sold packs and money received to spot any gaps.",
  },
  planned: {
    label: "Planned",
    original: "Intended",
    help: "The approved T-2 plan snapshot showing how many packs were scheduled to go out.",
  },
  sent: {
    label: "Sent",
    original: "Dispatched",
    help: "Packs loaded and sent out from a plant or distribution centre.",
  },
  delivered: {
    label: "Delivered",
    original: "Outward delivery",
    help: "Packs sent to an external customer or store. Excludes internal stock moves.",
  },
  internalMove: {
    label: "Moved between our sites",
    original: "Internal transfer",
    help: "Stock shifted between our own plant, DCs, or sites. Never counted as a sale or delivery.",
  },
  difference: {
    label: "Difference",
    original: "Deviation",
    help: "Gap between two stages (for example: Planned minus Sent, or Sent minus Sold).",
  },
  reasonFound: {
    label: "Reason found",
    original: "Explained",
    help: "A gap that has a verified reason code attached to a source row.",
  },
  needsReason: {
    label: "Needs a reason",
    original: "Unexplained",
    help: "A gap with no reason code attached yet — creates an Issue to investigate.",
  },
  issue: {
    label: "Issue",
    original: "Exception",
    help: "A flagged gap or data problem waiting for someone to review and resolve.",
  },
  upload: {
    label: "Upload",
    original: "Import batch",
    help: "A file, manual entry, or simulated API push brought into DairyFlow through one pipeline.",
  },
  matchColumns: {
    label: "Match your columns",
    original: "Column mapping",
    help: "Tells DairyFlow which spreadsheet header corresponds to each field.",
  },
  matchNames: {
    label: "Match names",
    original: "Alias resolution",
    help: "Links alternate customer or product nicknames to their official code.",
  },
  product: {
    label: "Product",
    original: "SKU",
    help: "A specific dairy item and pack size (for example: A2 Desi Cow Milk 500ml).",
  },
  amountDue: {
    label: "Amount due",
    original: "Receivable",
    help: "Pre-tax value of delivered packs (delivered qty × unit price).",
  },
  unmatchedPayment: {
    label: "Payment not matched yet",
    original: "Unallocated payment",
    help: "Money received that has not yet been linked to an invoice.",
  },
  shortSupplyCredit: {
    label: "Short-supply credit",
    original: "Short-supply adjustment",
    help: "Invoice reduction recorded when fewer packs were sent than ordered.",
  },
  lateChange: {
    label: "Late change",
    original: "Post-cutoff change",
    help: "An order quantity update made after the T-2 plan freeze. Saved as a new version.",
  },
  history: {
    label: "History",
    original: "Audit trail",
    help: "Chronological log showing who changed what and when.",
  },
  waitingForData: {
    label: "Waiting for data",
    original: "Pending",
    help: "Data has not arrived yet or the day has not closed — not counted as a shortage.",
  },
  fillRate: {
    label: "Fill rate",
    original: "Fulfilment %",
    help: "Percentage of planned packs that were actually delivered.",
  },
} satisfies Record<string, TermDef>;

export const NAV_LABELS = [
  { href: "/", label: "Home", key: "home" },
  { href: "/map", label: "Map", key: "map" },
  { href: "/reconciliation", label: "Checks", key: "checks" },
  { href: "/exceptions", label: "Issues", key: "issues" },
  { href: "/upload", label: "Upload", key: "upload" },
  { href: "/manual", label: "Add entry", key: "manual" },
  { href: "/masters", label: "Data", key: "data" },
  { href: "/connector", label: "Settings", key: "settings" },
] as const;

export const STATUS_DISPLAY: Record<string, { label: string; tone: "success" | "info" | "warning" | "error" | "neutral" | "accent" }> = {
  MATCHED: { label: "Matched", tone: "success" },
  PAID: { label: "Paid", tone: "success" },
  CLEAN: { label: "Clean", tone: "success" },
  COMPLETED: { label: "Done", tone: "success" },
  ACCEPTED: { label: "Accepted", tone: "success" },
  RESOLVED: { label: "Resolved", tone: "success" },

  EXPLAINED: { label: "Reason found", tone: "accent" },
  IN_REVIEW: { label: "In review", tone: "info" },
  OVERPAID: { label: "Overpaid", tone: "info" },

  PARTIAL: { label: "Partly paid", tone: "warning" },
  REVIEW: { label: "Needs review", tone: "warning" },
  DUPLICATE: { label: "Duplicate", tone: "warning" },
  DUPLICATE_FILE: { label: "Duplicate file", tone: "warning" },
  AMBIGUOUS: { label: "Unclear match", tone: "warning" },
  MISSING: { label: "Missing data", tone: "warning" },
  MEDIUM: { label: "Medium", tone: "warning" },

  PENDING: { label: "Waiting for data", tone: "neutral" },
  LOW: { label: "Low", tone: "neutral" },
  INTERNAL: { label: "Moved between our sites", tone: "neutral" },

  UNEXPLAINED: { label: "Needs a reason", tone: "error" },
  UNPAID: { label: "Unpaid", tone: "error" },
  OPEN: { label: "Open", tone: "error" },
  REOPENED: { label: "Reopened", tone: "error" },
  ERROR: { label: "Error", tone: "error" },
  FAILED: { label: "Failed", tone: "error" },
  HIGH: { label: "High", tone: "error" },
  RETURN: { label: "Return", tone: "accent" },
};
