// Small helpers for route handlers.
import type { ZodType } from "zod";

export function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

/** Parse + validate a JSON body. Returns the data or a ready-made error Response. */
export async function body<T>(request: Request, schema: ZodType<T>): Promise<{ data: T } | { error: Response }> {
  const json = await request.json().catch(() => null);
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { error: fail(`Invalid ${first?.path.join(".") || "request"}: ${first?.message ?? "bad input"}`) };
  }
  return { data: parsed.data };
}
