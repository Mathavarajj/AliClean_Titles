import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import logoAsset from "@/assets/aliclean-logo.png";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  Upload,
  FileSpreadsheet,
  Sparkles,
  Download,
  Pencil,
  Check,
  X,
  Trash2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Inbox,
  LogOut,
  MessageSquare,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { cleanTitle, parseCSV, toCSV } from "@/lib/title-cleaner";
import { optimizeTitle, optimizeBatch, type BatchProgress } from "@/lib/titleProcessor";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { useSubscriptionStatus } from "@/lib/useSubscriptionStatus";
import { consumeTitles } from "@/lib/subscription.functions";
import { UpgradeHeaderButton } from "@/components/UpgradeHeaderButton";
import { FeedbackForm } from "@/components/FeedbackForm";
import { DocumentExportModal } from "@/components/DocumentExportModal";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "AliClean — Clean AliExpress product titles in seconds" },
      {
        name: "description",
        content:
          "Upload a CSV of AliExpress product titles. We strip spam phrases, fix casing, and produce SEO-ready, Google Merchant Center compliant titles in seconds.",
      },
      { property: "og:title", content: "AliClean" },
      {
        property: "og:description",
        content: "Clean AliExpress product titles in seconds — SEO optimized, spam removed, GMC compliant.",
      },
    ],
  }),
  component: Index,
});

type RowStatus = "pending" | "ok" | "error" | "edited";
type Row = {
  id: string;
  original: string;
  cleaned: string;
  status: RowStatus;
};

function Index() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const subStatus = useSubscriptionStatus();
  const [rows, setRows] = useState<Row[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processed, setProcessed] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [downloadFormat, setDownloadFormat] = useState<"csv" | "xml">("csv");
  const maxLength = 150;
  const [summary, setSummary] = useState<{
    count: number;
    seconds: number;
  } | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const perPage = 10;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const ingestFile = useCallback(
    async (file: File) => {
      if (!subStatus.isAllowedToUpload) {
        const msg = subStatus.trialExpired
          ? "Your trial has ended. Upgrade to keep cleaning titles."
          : subStatus.periodExpired
            ? "Your billing period has ended. Please renew to continue."
            : subStatus.limitExceeded
              ? "You've hit your plan's title limit for this period."
              : "Uploads aren't available on your current plan.";
        toast.error("Upload blocked", { description: msg });
        return;
      }
      if (!/\.csv$/i.test(file.name)) {
        toast.error("That doesn't look like a CSV", {
          description: "Please choose a file ending in .csv to continue.",
        });
        return;
      }
      const text = await file.text();
      const parsed = parseCSV(text);
      if (parsed.length === 0) {
        toast.error("This file looks empty", {
          description: "We couldn't find any rows to read.",
        });
        return;
      }
      const colCount = Math.max(...parsed.map((r) => r.length));
      const avg = Array.from({ length: colCount }, (_, c) => {
        const vals = parsed.map((r) => r[c] ?? "");
        const total = vals.reduce((s, v) => s + v.length, 0);
        return total / vals.length;
      });
      const titleCol = avg.indexOf(Math.max(...avg));
      const first = parsed[0]?.[titleCol] ?? "";
      const looksHeader = /title|name|product/i.test(first) && first.length < 40;
      const dataRows = looksHeader ? parsed.slice(1) : parsed;
      const next: Row[] = dataRows
        .map((r, i) => ({
          id: `${Date.now()}-${i}`,
          original: (r[titleCol] ?? "").trim(),
          cleaned: "",
          status: "pending" as RowStatus,
        }))
        .filter((r) => r.original.length > 0);

      if (next.length === 0) {
        toast.error("No titles found", {
          description: "We scanned every column but couldn't find product titles.",
        });
        return;
      }
      setRows(next);
      setFileName(file.name);
      setProcessed(false);
      setSummary(null);
      setCurrentPage(1);
      toast.success(`Loaded ${next.length} titles`, {
        description: `From ${file.name} — ready when you are.`,
      });
    },
    [subStatus.isAllowedToUpload, subStatus.trialExpired, subStatus.periodExpired, subStatus.limitExceeded],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void ingestFile(file);
    },
    [ingestFile],
  );

  const onPickFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) void ingestFile(file);
      e.target.value = "";
    },
    [ingestFile],
  );

  const cleanOne = useCallback((original: string): { ok: boolean; value: string } => {
    try {
      let cleaned = cleanTitle(original);
      if (cleaned.length > maxLength) {
        cleaned = cleaned.slice(0, Math.max(0, maxLength - 3)).trimEnd() + "...";
      }
      if (!cleaned) return { ok: false, value: "" };
      return { ok: true, value: cleaned };
    } catch {
      return { ok: false, value: "" };
    }
  }, []);

  const processRow = useCallback(
    async (original: string): Promise<{ ok: boolean; value: string }> => {
      const local = cleanOne(original);
      if (!local.ok) return local;
      try {
        const result = await optimizeTitle(local.value);
        let polished = result.aiPolished?.trim() || local.value;
        if (polished.length > maxLength) {
          polished = polished.slice(0, Math.max(0, maxLength - 3)).trimEnd() + "...";
        }
        return { ok: true, value: polished };
      } catch {
        return { ok: true, value: local.value };
      }
    },
    [cleanOne, maxLength],
  );

  const handleClean = useCallback(async () => {
    if (rows.length === 0) return;
    setIsProcessing(true);
    setProcessed(false);
    setSummary(null);
    setBatchProgress(null);
    const started = performance.now();

    const snapshot = rows;
    const localResults = snapshot.map((r) => cleanOne(r.original));

    const eligibleIdx: number[] = [];
    const eligibleTitles: string[] = [];
    localResults.forEach((res, i) => {
      if (res.ok && res.value.length >= 3) {
        eligibleIdx.push(i);
        eligibleTitles.push(res.value);
      }
    });

    const isReclean = processed;
    const polishedByIdx = new Map<number, string | null>();
    if (eligibleTitles.length > 0) {
      if (!isReclean) {
        let q: { allowed: boolean; reason: string | null; remaining: number };
        try {
          q = await consumeTitles({ data: { count: eligibleTitles.length } });
        } catch (err) {
          toast.error("Couldn't verify your plan", {
            description: err instanceof Error ? err.message : "Please try again.",
          });
          setIsProcessing(false);
          return;
        }
        if (!q.allowed) {
          const msg =
            q.reason === "trial_expired"
              ? "Your trial has ended. Upgrade to keep cleaning titles."
              : q.reason === "period_expired"
                ? "Your billing period has ended. Please renew."
                : q.reason === "limit_exceeded"
                  ? `You have ${q.remaining} title${q.remaining === 1 ? "" : "s"} left this period.`
                  : "Cleaning blocked by your current plan.";
          toast.error("Limit reached", { description: msg });
          setIsProcessing(false);
          await subStatus.refresh();
          return;
        }
      }

      setBatchProgress({
        currentBatch: 0,
        totalBatches: Math.ceil(eligibleTitles.length / 10),
        processed: 0,
        total: eligibleTitles.length,
      });
      const batchResults = await optimizeBatch(eligibleTitles, {
        onProgress: (p) => setBatchProgress(p),
      });
      eligibleIdx.forEach((origIdx, k) => {
        polishedByIdx.set(origIdx, batchResults[k].aiPolished);
      });
      await subStatus.refresh();
    }

    const nextRows: Row[] = snapshot.map((r, i) => {
      const local = localResults[i];
      if (!local.ok) {
        return { ...r, cleaned: "", status: "error" as RowStatus };
      }
      let value = polishedByIdx.get(i) ?? local.value;
      if (!value) value = local.value;
      if (value.length > maxLength) {
        value = value.slice(0, Math.max(0, maxLength - 3)).trimEnd() + "...";
      }
      return { ...r, cleaned: value, status: "ok" as RowStatus };
    });
    setRows(nextRows);

    const elapsed = (performance.now() - started) / 1000;
    setIsProcessing(false);
    setProcessed(true);
    setBatchProgress(null);
    setSummary({ count: rows.length, seconds: Math.round(elapsed * 10) / 10 });
    toast.success("All done", {
      description: `Polished ${rows.length} titles in ${(Math.round(elapsed * 10) / 10).toFixed(1)}s.`,
    });
  }, [rows, cleanOne, maxLength, user, fileName, subStatus, processed]);

  const retryRow = useCallback(
    async (id: string) => {
      const target = rows.find((r) => r.id === id);
      if (!target) return;
      const out = await processRow(target.original);
      setRows((prev) =>
        prev.map((r) => (r.id === id ? { ...r, cleaned: out.value, status: out.ok ? "ok" : "error" } : r)),
      );
    },
    [rows, processRow],
  );

  const handleDownload = useCallback(() => {
    const titles = rows.map((r) => r.cleaned ?? "");
    const base = fileName?.replace(/\.[^.]+$/, "") ?? "titles";

    let content = "";
    let mime = "text/plain;charset=utf-8";
    let ext = "txt";

    if (downloadFormat === "csv") {
      content = toCSV([["Cleaned Title"], ...titles.map((t) => [t])]);
      mime = "text/csv;charset=utf-8";
      ext = "csv";
    } else {
      const escapeXml = (v: string) =>
        v
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&apos;");
      const body = titles.map((t) => `  <title>${escapeXml(t)}</title>`).join("\n");
      content = `<?xml version="1.0" encoding="UTF-8"?>\n<titles>\n${body}\n</titles>\n`;
      mime = "application/xml;charset=utf-8";
      ext = "xml";
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}-cleaned.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [rows, fileName, downloadFormat]);

  const reset = useCallback(() => {
    setRows([]);
    setFileName(null);
    setProcessed(false);
    setIsProcessing(false);
    setSummary(null);
    setCurrentPage(1);
  }, []);

  const startEdit = (r: Row) => {
    setEditingId(r.id);
    setEditValue(r.cleaned);
  };
  const saveEdit = () => {
    setRows((prev) =>
      prev.map((r) => (r.id === editingId ? { ...r, cleaned: editValue, status: "edited" as RowStatus } : r)),
    );
    setEditingId(null);
  };

  const stats = useMemo(() => {
    if (!processed) return null;
    const totalSaved = rows.reduce((s, r) => s + Math.max(0, r.original.length - r.cleaned.length), 0);
    const edited = rows.filter((r) => r.status === "edited").length;
    const errored = rows.filter((r) => r.status === "error").length;
    return { totalSaved, edited, errored };
  }, [rows, processed]);

  // Silence unused-var warning for fileInputRef (kept for potential future use).
  void fileInputRef;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border/60 bg-background/80 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <img
              src={logoAsset}
              alt="AliClean logo"
              className="h-8 w-8 shrink-0 rounded-lg object-cover sm:h-9 sm:w-9"
            />
            <span className="truncate font-semibold tracking-tight">AliClean</span>
          </Link>
          <TooltipProvider delayDuration={200}>
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {user?.email && (
                <span className="hidden max-w-45 truncate text-xs text-muted-foreground lg:inline">
                  {user.email}
                </span>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => setFeedbackOpen(true)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background p-0 text-foreground transition hover:bg-secondary sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs sm:font-medium"
                    aria-label="Send feedback"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Feedback</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="sm:hidden">
                  <p>Send feedback</p>
                </TooltipContent>
              </Tooltip>
              <UpgradeHeaderButton compact />
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={async () => {
                      await signOut();
                      navigate({ to: "/login", replace: true });
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-destructive/30 bg-background p-0 text-destructive transition hover:bg-destructive/10 hover:text-destructive sm:w-auto sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs sm:font-medium"
                    aria-label="Sign out"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Sign out</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="sm:hidden">
                  <p>Sign out</p>
                </TooltipContent>
              </Tooltip>
            </div>
          </TooltipProvider>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 sm:pt-16">
        {processed && rows.length > 0 && (
          <div className="mx-auto mb-8 max-w-6xl">
            <DocumentExportModal rows={rows} sourceName={fileName} />
          </div>
        )}

        {/* Uploader */}
        <div className="mx-auto max-w-3xl">
          {rows.length === 0 ? (
            <label
              onDragOver={(e) => {
                if (!subStatus.isAllowedToUpload) return;
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={subStatus.isAllowedToUpload ? onDrop : (e) => e.preventDefault()}
              aria-disabled={!subStatus.isAllowedToUpload}
              className={`group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-card px-6 py-20 text-center transition ${
                !subStatus.isAllowedToUpload
                  ? "cursor-not-allowed border-border opacity-60"
                  : isDragging
                    ? "cursor-pointer border-success bg-accent/40 shadow-(--shadow-glow)"
                    : "cursor-pointer border-border hover:border-foreground/30 hover:bg-secondary/50"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                disabled={!subStatus.isAllowedToUpload}
                className="hidden"
                onChange={onPickFile}
              />
              <div className="relative mb-2">
                <div className="absolute inset-0 -m-6 rounded-full bg-secondary/60 blur-2xl" />
                <div className="relative grid h-20 w-20 place-items-center rounded-2xl border border-border bg-background shadow-(--shadow-elegant) transition group-hover:-translate-y-0.5">
                  <Inbox className="h-9 w-9 text-muted-foreground" strokeWidth={1.5} />
                  <div className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground">
                    <Upload className="h-3.5 w-3.5" />
                  </div>
                </div>
              </div>
              <h2 className="mt-5 text-lg font-semibold">Start with a CSV</h2>
              <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
                Drop in your AliExpress export — we'll auto-detect the column with your product titles and prepare them
                for cleanup.
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground">
                <Upload className="h-3.5 w-3.5" />
                Choose a file
              </div>
              <p className="mt-5 text-xs text-muted-foreground">.csv up to 10MB · processed locally in your browser</p>
            </label>
          ) : (
            <>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-(--shadow-elegant)">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-secondary text-foreground">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{fileName}</p>
                  <p className="text-xs text-muted-foreground">{rows.length} titles loaded</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={reset}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition hover:text-foreground sm:h-auto sm:w-auto sm:gap-1.5 sm:px-3 sm:py-2"
                  aria-label="Clear file"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden text-xs font-medium sm:inline">Clear</span>
                </button>
                <button
                  onClick={handleClean}
                  disabled={isProcessing || !subStatus.isAllowedToUpload}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-(--shadow-elegant) transition hover:opacity-95 disabled:opacity-70 sm:px-5"
                >
                  <Sparkles className={`h-4 w-4 ${isProcessing ? "animate-pulse" : ""}`} />
                  {isProcessing ? "Cleaning…" : processed ? "Re-clean titles" : "Clean titles"}
                </button>
              </div>
            </div>
            </>
          )}

        </div>

        {/* Batch progress */}
        {isProcessing && batchProgress && batchProgress.totalBatches > 0 && (
          <div className="mx-auto mt-4 max-w-3xl rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>
                Processing batch {batchProgress.currentBatch}/{batchProgress.totalBatches}…
              </span>
              <span>
                {batchProgress.processed}/{batchProgress.total} titles
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{
                  width: `${batchProgress.total === 0 ? 0 : Math.round((batchProgress.processed / batchProgress.total) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Preview Table */}
      {rows.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-(--shadow-elegant)">
            <div className="hidden grid-cols-[1fr_1fr] border-b border-border bg-secondary/40 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground md:grid">
              <div>Original Title</div>
              <div className="flex items-center gap-2">
                Cleaned Title
                {processed && (
                  <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-medium text-success normal-case">
                    Ready
                  </span>
                )}
              </div>
            </div>
            <div className="divide-y divide-border">
              {rows.slice((currentPage - 1) * perPage, currentPage * perPage).map((r) => {
                const isEdited = r.status === "edited";
                const isError = r.status === "error";
                return (
                  <div
                    key={r.id}
                    className={`grid grid-cols-1 gap-3 px-5 py-4 transition md:grid-cols-[1fr_1fr] md:gap-6 ${
                      isEdited ? "bg-amber-50/70" : "hover:bg-secondary/30"
                    }`}
                  >
                    <div>
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground md:hidden">
                        Original
                      </div>
                      <div className="text-sm leading-relaxed text-muted-foreground">{r.original}</div>
                    </div>
                    <div>
                      <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground md:hidden">
                        Cleaned
                        {isEdited && (
                          <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-medium text-amber-700">
                            Edited
                          </span>
                        )}
                      </div>
                      <div className="text-sm leading-relaxed">
                        {isProcessing ? (
                          <div className="space-y-2">
                            <div className="relative h-3 w-[90%] overflow-hidden rounded bg-secondary">
                              <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-linear-to-r from-transparent via-foreground/10 to-transparent" />
                            </div>
                            <div className="relative h-3 w-[65%] overflow-hidden rounded bg-secondary">
                              <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-linear-to-r from-transparent via-foreground/10 to-transparent" />
                            </div>
                          </div>
                        ) : !processed ? (
                          <span className="text-xs italic text-muted-foreground/70">Awaiting cleanup…</span>
                        ) : isError ? (
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2 text-amber-700">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              <span className="text-sm">We couldn't process this row.</span>
                            </div>
                            <button
                              onClick={() => retryRow(r.id)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition hover:bg-secondary"
                            >
                              <RefreshCw className="h-3 w-3" /> Retry
                            </button>
                          </div>
                        ) : editingId === r.id ? (
                          <div className="flex items-start gap-2">
                            <textarea
                              autoFocus
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="min-h-15 flex-1 resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                            />
                            <div className="flex shrink-0 flex-col gap-1">
                              <button
                                onClick={saveEdit}
                                className="grid h-7 w-7 place-items-center rounded-md bg-success text-success-foreground transition hover:opacity-90"
                                aria-label="Save"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => setEditingId(null)}
                                className="grid h-7 w-7 place-items-center rounded-md border border-border bg-background text-muted-foreground transition hover:text-foreground"
                                aria-label="Cancel"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(r)}
                            className="group flex w-full items-start justify-between gap-3 rounded-md text-left transition"
                            aria-label="Edit cleaned title"
                          >
                            <span className="font-medium text-foreground">
                              {r.cleaned}
                              {isEdited && (
                                <span className="ml-2 hidden rounded-full bg-amber-500/15 px-2 py-0.5 align-middle text-[10px] font-medium text-amber-700 md:inline">
                                  Edited
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 rounded-md p-1.5 text-muted-foreground opacity-60 transition group-hover:bg-secondary group-hover:text-foreground group-hover:opacity-100">
                              <Pencil className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {rows.length > perPage && (
              <div className="flex items-center justify-between border-t border-border bg-secondary/30 px-5 py-3">
                <span className="text-xs text-muted-foreground">
                  Page {currentPage} of {Math.ceil(rows.length / perPage)} · {rows.length} titles
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-foreground transition hover:bg-secondary disabled:opacity-50"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(Math.ceil(rows.length / perPage), p + 1))}
                    disabled={currentPage === Math.ceil(rows.length / perPage)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-foreground transition hover:bg-secondary disabled:opacity-50"
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send feedback</DialogTitle>
            <DialogDescription>Tell us what's working, what's broken, or what you'd like next.</DialogDescription>
          </DialogHeader>
          <FeedbackForm variant="plain" onSuccess={() => setFeedbackOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
