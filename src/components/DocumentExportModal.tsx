import { useMemo, useState } from "react";
import { FileText, FileType2, FileDown, Loader2, Files } from "lucide-react";
import { toast } from "sonner";
import { exportPdf, exportWord, exportText, type ExportItem } from "@/lib/documentExport";
import { cn } from "@/lib/utils";

export type ExportRow = ExportItem & { status?: string };

type Format = "pdf" | "word" | "text";
type Scope = "all" | "edited";

const FORMATS: {
  id: Format;
  emoji: string;
  title: string;
  description: string;
  icon: typeof FileText;
}[] = [
  {
    id: "pdf",
    emoji: "📄",
    title: "PDF Report",
    description: "Formatted catalog with header, timestamp and an Original vs Cleaned table.",
    icon: FileType2,
  },
  {
    id: "word",
    emoji: "📝",
    title: "Word Document",
    description: "Editable .doc file — perfect for client hand-off or further editing.",
    icon: FileText,
  },
  {
    id: "text",
    emoji: "🧾",
    title: "Plain Text List",
    description: "Numbered list of cleaned titles for quick copy-pasting.",
    icon: Files,
  },
];

export function DocumentExportModal({ rows, sourceName }: { rows: ExportRow[]; sourceName?: string | null }) {
  const [format, setFormat] = useState<Format>("pdf");
  const [scope, setScope] = useState<Scope>("all");
  const [busy, setBusy] = useState(false);

  const editedCount = useMemo(() => rows.filter((r) => r.status === "edited").length, [rows]);
  const items = useMemo(
    () =>
      (scope === "edited" ? rows.filter((r) => r.status === "edited") : rows).map((r) => ({
        original: r.original,
        cleaned: r.cleaned,
      })),
    [rows, scope],
  );

  const handleExport = async () => {
    if (items.length === 0) {
      toast.error("Nothing to export", { description: "No rows match the selected filter." });
      return;
    }
    setBusy(true);
    try {
      const run = format === "pdf" ? exportPdf : format === "word" ? exportWord : exportText;
      const filename = await run(items, { sourceName });
      toast.success("Document ready", { description: `${filename} downloaded (${items.length} items).` });
    } catch (err) {
      toast.error("Couldn't generate the document", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-elegant)] sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <FileDown className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">Export Catalog Documents</h2>
          <p className="text-sm text-muted-foreground">Turn your cleaned titles into a shareable document.</p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {FORMATS.map((f) => {
          const active = format === f.id;
          const Icon = f.icon;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              aria-pressed={active}
              disabled={busy}
              className={cn(
                "group rounded-xl border p-4 text-left transition disabled:opacity-60",
                active
                  ? "border-primary bg-primary/5 shadow-[var(--shadow-elegant)]"
                  : "border-border bg-background hover:border-foreground/25 hover:bg-secondary/50",
              )}
            >
              <div className="flex items-center gap-2">
                <Icon className={cn("h-4 w-4", active ? "text-primary" : "text-muted-foreground")} />
                <span className="text-sm font-semibold text-foreground">
                  {f.emoji} {f.title}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{f.description}</p>
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <label htmlFor="export-scope" className="text-xs font-medium text-muted-foreground">
            Include
          </label>
          <select
            id="export-scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as Scope)}
            disabled={busy}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition focus:border-primary disabled:opacity-60"
          >
            <option value="all">All cleaned items ({rows.length})</option>
            <option value="edited">Manually refined only ({editedCount})</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={busy || items.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating…
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4" />
              Export {format === "pdf" ? "PDF" : format === "word" ? "Word" : "Text"}
            </>
          )}
        </button>
      </div>
    </section>
  );
}
