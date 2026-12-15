import { config,receiveSubscription } from "@/lib/server/membership";
export async function POST(req:Request) {
  const c=config();
  if(!c)return new Response(null,{status:503});
  const status=await receiveSubscription(await req.text(),req.headers.get("x-signature"),c);
  return new Response(null,{status});
}
