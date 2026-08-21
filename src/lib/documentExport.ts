// Client-side document export helpers (PDF / Word / Text).
// jsPDF is imported dynamically so it never enters the SSR bundle.

export interface ExportItem {
  original: string;
  cleaned: string;
}

export interface ExportMeta {
  /** Source file name, used for the download name and the report subtitle. */
  sourceName?: string | null;
}

const BRAND = "AliClean";

function baseName(meta: ExportMeta) {
  const raw = meta.sourceName?.replace(/\.[^.]+$/, "") ?? "aliclean-catalog";
  return raw.replace(/[^\w.-]+/g, "-").slice(0, 60) || "aliclean-catalog";
}

function timestamp() {
  return new Date().toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(v: string) {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Professional multi-page PDF catalog report. */
export async function exportPdf(items: ExportItem[], meta: ExportMeta = {}): Promise<string> {
  const [{ jsPDF }, autoTableMod] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = (autoTableMod as unknown as { default: typeof import("jspdf-autotable").default }).default;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const generated = timestamp();

  // Header band
  doc.setFillColor(15, 32, 60);
  doc.rect(0, 0, pageWidth, 76, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(BRAND, 40, 38);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Product Catalog Report", 40, 56);
  doc.text(`Generated ${generated}`, pageWidth - 40, 38, { align: "right" });
  doc.text(`${items.length} item${items.length === 1 ? "" : "s"}`, pageWidth - 40, 56, { align: "right" });

  doc.setTextColor(60, 70, 85);
  doc.setFontSize(9);
  if (meta.sourceName) {
    doc.text(`Source: ${meta.sourceName}`, 40, 98);
  }

  autoTable(doc, {
    startY: meta.sourceName ? 112 : 98,
    head: [["#", "Original Title", "Cleaned Title"]],
    body: items.map((it, i) => [String(i + 1), it.original, it.cleaned]),
    styles: { font: "helvetica", fontSize: 8.5, cellPadding: 6, valign: "top", textColor: [30, 41, 59] },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold", fontSize: 9 },
    alternateRowStyles: { fillColor: [246, 248, 252] },
    columnStyles: {
      0: { cellWidth: 28, halign: "right", textColor: [120, 130, 145] },
      1: { cellWidth: 232 },
      2: { cellWidth: 232, textColor: [15, 32, 60], fontStyle: "bold" },
    },
    margin: { left: 40, right: 40, bottom: 46 },
    didDrawPage: () => {
      const page = doc.getNumberOfPages();
      const h = doc.internal.pageSize.getHeight();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(140, 148, 160);
      doc.text(`${BRAND} — cleaned product titles`, 40, h - 24);
      doc.text(`Page ${page}`, pageWidth - 40, h - 24, { align: "right" });
    },
  });

  const filename = `${baseName(meta)}-catalog.pdf`;
  triggerDownload(doc.output("blob"), filename);
  return filename;
}

/** Word-compatible .doc document (HTML blob) with a formatted title list. */
export async function exportWord(items: ExportItem[], meta: ExportMeta = {}): Promise<string> {
  const rows = items
    .map(
      (it, i) => `<tr>
  <td style="padding:6px 8px;border:1px solid #d9dee7;color:#7a8494;">${i + 1}</td>
  <td style="padding:6px 8px;border:1px solid #d9dee7;color:#4a5568;">${escapeHtml(it.original)}</td>
  <td style="padding:6px 8px;border:1px solid #d9dee7;color:#0f203c;font-weight:bold;">${escapeHtml(it.cleaned)}</td>
</tr>`,
    )
    .join("\n");

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><title>${BRAND} Catalog</title></head>
<body style="font-family:Calibri,Arial,sans-serif;font-size:11pt;">
  <h1 style="color:#0f203c;margin-bottom:2px;">${BRAND} — Product Catalog</h1>
  <p style="color:#6b7280;margin-top:0;">
    Generated ${escapeHtml(timestamp())} &middot; ${items.length} item${items.length === 1 ? "" : "s"}
    ${meta.sourceName ? `&middot; Source: ${escapeHtml(meta.sourceName)}` : ""}
  </p>
  <table style="border-collapse:collapse;width:100%;font-size:10pt;">
    <thead>
      <tr style="background:#2563eb;color:#ffffff;">
        <th style="padding:6px 8px;border:1px solid #2563eb;text-align:left;">#</th>
        <th style="padding:6px 8px;border:1px solid #2563eb;text-align:left;">Original Title</th>
        <th style="padding:6px 8px;border:1px solid #2563eb;text-align:left;">Cleaned Title</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body></html>`;

  const filename = `${baseName(meta)}-catalog.doc`;
  triggerDownload(new Blob([html], { type: "application/msword;charset=utf-8" }), filename);
  return filename;
}

/** Plain text list of cleaned titles for quick copy-paste. */
export async function exportText(items: ExportItem[], meta: ExportMeta = {}): Promise<string> {
  const header = [
    `${BRAND} — Cleaned Product Titles`,
    `Generated ${timestamp()} · ${items.length} item${items.length === 1 ? "" : "s"}`,
    meta.sourceName ? `Source: ${meta.sourceName}` : null,
    "",
  ]
    .filter(Boolean)
    .join("\n");

  const body = items.map((it, i) => `${i + 1}. ${it.cleaned}`).join("\n");
  const filename = `${baseName(meta)}-titles.txt`;
  triggerDownload(new Blob([`${header}\n${body}\n`], { type: "text/plain;charset=utf-8" }), filename);
  return filename;
}
