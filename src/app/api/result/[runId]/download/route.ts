import { plusAccess } from "@/lib/server/reportAccess";
import { z } from "zod";
import { getRun, isUnlocked } from "@/lib/server/runStore";
import { resultReport } from "@/lib/server/resultReport";

export async function GET(_request: Request, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  try {
    if (z.uuid().safeParse(runId).success && (await isUnlocked(runId) || await plusAccess(runId))) {
      const run = await getRun(runId);
      if (run?.runId === runId && run.ranking?.length) {
        return new Response(resultReport(run), { headers: { ...headers,
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": 'attachment; filename="Find-Your-Place.txt"',
        } });
      }
    }
    return new Response("Results unavailable", { status: 404, headers });
  } catch {
    return new Response("Please try again later", { status: 503, headers });
  }
}
