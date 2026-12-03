// ILMU LLM wrapper (SPEC.md section 4). SERVER ONLY: reads the API key from the
// environment. Never import this from a "use client" file.

import type { ZodType } from "zod";

export type LLMErrorCode = "no_key" | "bad_key" | "quota" | "rate_limit" | "bad_output" | "network" | "http";

export class LLMError extends Error {
  constructor(
    public code: LLMErrorCode,
    message: string
  ) {
    super(message);
    this.name = "LLMError";
  }
}

/** Friendly words for the UI. */
export const LLM_ERROR_TEXT: Record<LLMErrorCode, string> = {
  no_key: "The receipt reader isn't set up yet (missing AI key on the server).",
  bad_key: "The receipt reader's AI key was not accepted. Please check the key on the server.",
  quota: "The receipt reader has used up its AI quota for now. Please try again later.",
  rate_limit: "The receipt reader is busy. Please try again in a minute.",
  bad_output: "The AI gave an answer we couldn't use. Please try again.",
  network: "We couldn't reach the receipt reader. Check your internet and try again.",
  http: "The receipt reader had a problem. Please try again.",
};

const TIMEOUT_MS = 90_000; // reasoning models can be slow
const MAX_RATE_RETRIES = 2;

type ContentPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | ContentPart[];
}

function config() {
  const baseUrl = process.env.LLM_BASE_URL || "https://api.ilmu.ai/v1";
  const apiKey = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL || "ilmu-mini-v3.3";
  if (!apiKey) throw new LLMError("no_key", LLM_ERROR_TEXT.no_key);
  return { baseUrl: baseUrl.replace(/\/$/, ""), apiKey, model };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function chat(messages: ChatMessage[], temperature: number, modelOverride?: string): Promise<string> {
  const { baseUrl, apiKey, model: defaultModel } = config();
  const model = modelOverride || defaultModel;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages, temperature }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new LLMError("network", LLM_ERROR_TEXT.network);
    }

    if (res.ok) {
      const data = await res.json().catch(() => null);
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) throw new LLMError("bad_output", LLM_ERROR_TEXT.bad_output);
      return content;
    }

    const code = res.headers.get("x-ilmu-error-code") ?? "";
    if (code === "billing.token_quota_exhausted") throw new LLMError("quota", LLM_ERROR_TEXT.quota);
    if (res.status === 429 && (code === "rate_limit.exceeded" || !code)) {
      if (attempt < MAX_RATE_RETRIES) {
        const retryAfter = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * (attempt + 1));
        continue;
      }
      throw new LLMError("rate_limit", LLM_ERROR_TEXT.rate_limit);
    }
    if (res.status === 401 || res.status === 403) throw new LLMError("bad_key", LLM_ERROR_TEXT.bad_key);
    throw new LLMError("http", `${LLM_ERROR_TEXT.http} (HTTP ${res.status})`);
  }
}

/** Pull the JSON object out of a reply (models sometimes wrap it in ``` fences or add words). */
export function extractJSON(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : text).trim();
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(body.slice(start, end + 1));
    throw new Error("No JSON object found");
  }
}

function describeIssues(err: { issues: { path: PropertyKey[]; message: string }[] }): string {
  return err.issues
    .slice(0, 8)
    .map((i) => `${i.path.map(String).join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

/**
 * Ask for JSON, validate it with zod. On a bad answer, retry once and tell the model
 * exactly what was wrong. Throws LLMError on failure.
 */
export async function chatJSON<T>(
  system: string,
  user: string,
  schema: ZodType<T>,
  { temperature = 0.4, model, imageDataUrl }: { temperature?: number; model?: string; imageDataUrl?: string } = {}
): Promise<T> {
  const messages: ChatMessage[] = [
    { role: "system", content: system },
    {
      role: "user",
      // With a photo: send text + image together (OpenAI-compatible "image_url" part).
      content: imageDataUrl
        ? [
            { type: "text", text: user },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ]
        : user,
    },
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await chat(messages, temperature, model);
    let problem: string;
    try {
      const parsed = schema.safeParse(extractJSON(reply));
      if (parsed.success) return parsed.data;
      problem = describeIssues(parsed.error);
    } catch {
      problem = "Your reply was not valid JSON.";
    }
    messages.push(
      { role: "assistant", content: reply },
      { role: "user", content: `That JSON was not valid: ${problem}. Reply again with ONLY the corrected JSON.` }
    );
  }
  throw new LLMError("bad_output", LLM_ERROR_TEXT.bad_output);
}
