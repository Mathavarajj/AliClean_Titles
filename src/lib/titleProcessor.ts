// Two-layer title processing pipeline.
// Layer 1: local regex cleanup via stripJunkFromTitle (instant).
// Layer 2: AI polish via Supabase Edge Function (batched).

import { stripJunkFromTitle, type StripJunkResult } from "./title-cleaner";

const AI_ENDPOINT =
  "https://qhtxcyltsiybxbwiqrgu.supabase.co/functions/v1/clean-title";

export const BATCH_SIZE = 10;

export interface ProcessedTitle {
  original: string;
  regexCleaned: string;
  removedTags: string[];
  aiPolished: string | null;
  aiError: string | null;
}

export interface BatchProgress {
  currentBatch: number;
  totalBatches: number;
  processed: number;
  total: number;
}

export function runLayer1(title: string): StripJunkResult {
  return stripJunkFromTitle(title);
}

/**
 * Send a batch of titles to the Edge Function.
 * Request:  { titles: string[] }
 * Response: { cleanedTitles: string[] }
 */
export async function runLayer2(
  titles: string[],
  signal?: AbortSignal,
): Promise<string[]> {
  const res = await fetch(AI_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ titles }),
    signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `AI service returned ${res.status}${text ? `: ${text.slice(0, 200)}` : ""}`,
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    cleanedTitles?: unknown;
    cleaned_titles?: unknown;
  };
  const arr = data.cleanedTitles ?? data.cleaned_titles;
  if (!Array.isArray(arr)) {
    throw new Error("AI service returned an unexpected response shape.");
  }
  if (arr.length !== titles.length) {
    throw new Error(
      `AI service returned ${arr.length} titles for a batch of ${titles.length}.`,
    );
  }
  return arr.map((v) => (typeof v === "string" ? v.trim() : ""));
}

/**
 * Single-title convenience wrapper. Runs Layer 1 then sends a batch of one.
 */
export async function optimizeTitle(
  title: string,
  signal?: AbortSignal,
): Promise<ProcessedTitle> {
  const [result] = await optimizeBatch([title], { signal });
  return result;
}

/**
 * Process an array of raw titles:
 *  A. Layer 1 (regex) on every title
 *  B. Chunk regex-cleaned titles into BATCH_SIZE groups
 *  C. Call Layer 2 sequentially per chunk
 *  D. Merge back into ProcessedTitle[] preserving order
 */
export async function optimizeBatch(
  titles: string[],
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: BatchProgress) => void;
    batchSize?: number;
  } = {},
): Promise<ProcessedTitle[]> {
  const { signal, onProgress, batchSize = BATCH_SIZE } = options;

  // Step A — Layer 1 for all titles.
  const results: ProcessedTitle[] = titles.map((original) => {
    const { cleaned, removed_tags } = runLayer1(original);
    return {
      original,
      regexCleaned: cleaned,
      removedTags: removed_tags,
      aiPolished: null,
      aiError: null,
    };
  });

  // Step B — collect indices eligible for AI polish, then chunk.
  const eligible: number[] = [];
  results.forEach((r, i) => {
    if (r.regexCleaned.trim().length >= 3) {
      eligible.push(i);
    } else {
      r.aiError = "Skipped AI polish — cleaned title is too short.";
    }
  });

  const chunks: number[][] = [];
  for (let i = 0; i < eligible.length; i += batchSize) {
    chunks.push(eligible.slice(i, i + batchSize));
  }

  const totalBatches = chunks.length;
  let processed = 0;

  if (totalBatches === 0) {
    onProgress?.({ currentBatch: 0, totalBatches: 0, processed: 0, total: titles.length });
    return results;
  }

  // Step C — sequential batches.
  for (let b = 0; b < chunks.length; b++) {
    const idxs = chunks[b];
    const inputs = idxs.map((i) => results[i].regexCleaned);
    onProgress?.({
      currentBatch: b + 1,
      totalBatches,
      processed,
      total: titles.length,
    });

    try {
      const polished = await runLayer2(inputs, signal);
      idxs.forEach((origIdx, k) => {
        const value = polished[k];
        if (value && value.length > 0) {
          results[origIdx].aiPolished = value;
        } else {
          results[origIdx].aiError = "Empty response from AI service.";
        }
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unknown error contacting AI service.";
      idxs.forEach((origIdx) => {
        results[origIdx].aiError = message;
      });
    }

    processed += idxs.length;
    onProgress?.({
      currentBatch: b + 1,
      totalBatches,
      processed,
      total: titles.length,
    });
  }

  // Step D — results already in original order.
  return results;
}
