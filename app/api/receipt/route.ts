// POST /api/receipt { image: dataURL, currency } → { draft }
// The AI reads the photo; lib/receipt.ts checks the numbers. Key stays on the server.
import { z } from "zod";
import { chatJSON, LLMError, LLM_ERROR_TEXT } from "@/lib/llm";
import { RECEIPT_PROMPT, ReceiptAI, toDraft } from "@/lib/receipt";
import { body } from "@/lib/http";
import { CURRENCIES } from "@/lib/schemas";

export const maxDuration = 60; // reading a photo can take a while

const Req = z.object({
  image: z
    .string()
    .max(3_000_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,/, "must be a photo (JPEG/PNG/WebP)"),
  currency: z.enum(CURRENCIES).default("MYR"),
});

export async function POST(request: Request) {
  const b = await body(request, Req);
  if ("error" in b) return b.error;
  try {
    const ai = await chatJSON(RECEIPT_PROMPT, "Read this receipt.", ReceiptAI, {
      temperature: 0.1,
      model: process.env.LLM_VISION_MODEL || "ilmu-vision-v1.3",
      imageDataUrl: b.data.image,
    });
    return Response.json({ draft: toDraft(ai, b.data.currency) });
  } catch (e) {
    const err = e instanceof LLMError ? e : new LLMError("http", LLM_ERROR_TEXT.http);
    console.warn("receipt read failed:", err.code, err.message);
    return Response.json(
      { error: `${err.message} You can still type the items in.`, code: err.code },
      { status: err.code === "no_key" || err.code === "bad_key" ? 503 : 502 }
    );
  }
}
