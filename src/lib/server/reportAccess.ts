import "server-only";
import { reportOwner, saveMemberReport } from "./memberReports";
import { memberEmail } from "./member";
import { accessible, config, subscriptions } from "./membership";

// Possession of the private quiz URL and a verified paid session are both required.
// A bookmark cannot be reassigned and never becomes a permanent payment record.
export async function plusAccess(runId: string, save = false) {
  const c = config();
  if (!c) return false;
  const email = await memberEmail();
  if (!email || !(await subscriptions(email, c)).some(s => accessible(s))) return false;
  if (save) return saveMemberReport(runId, c.sandbox, email);
  return (await reportOwner(runId, c.sandbox)) === email;
}
