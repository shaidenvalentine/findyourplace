import { allow, localRequest, response } from "@/lib/server/member";
import { checkoutEmail } from "@/lib/server/deliverResults";
import { sendEmail } from "@/lib/server/email";

export async function POST(req:Request) {
  if (!localRequest(req)) return response({},403);
  const body = await req.json().catch(()=>null);
  const email = checkoutEmail(body?.email);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if(!email || !message || message.length>3000) return response({},400);
  const to = checkoutEmail(process.env.FYP_SUPPORT_TO);
  if(!to) return response({},503);
  try {
    if (!await allow(req,"support",email)) return response({},429);
    const text = "Find Your Place support request\nReply address (unverified) " + email + "\n\n" + message;
    const html = "<p>"+text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll("\n","<br>")+"</p>";
    const ok=await sendEmail({to,replyTo:email,subject:"Find Your Place · customer support",html,text});
    return response({ok},ok?200:503);
  } catch { return response({},503); }
}
