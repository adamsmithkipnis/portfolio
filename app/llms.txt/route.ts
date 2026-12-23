import { buildLlmsTxt } from "@/lib/llms-txt";

// Built once at build time from config; nothing in it depends on the request.
export const dynamic = "force-static";

export function GET() {
  return new Response(buildLlmsTxt(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
