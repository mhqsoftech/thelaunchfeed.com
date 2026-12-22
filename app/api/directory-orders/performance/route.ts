import { z } from "zod";
import { prisma } from "@/lib/db";
import { isAdminUser } from "@/lib/auth";
import { directoryAccess } from "@/lib/directory-orders/access";
import { performance as summarize } from "@/lib/directory-orders/assistant";
import { testProducts } from "@/lib/directory-orders/payment";

const prefix = "directory.visits.";
const where = { status:"PAID" as const, productId:{notIn:Object.values(testProducts)} };
export async function GET() {
  const {user,status} = await directoryAccess();
  if (!user || !isAdminUser(user)) return new Response(null,{status:user?403:status});
  const [tasks,counts] = await Promise.all([
    prisma.directoryTask.findMany({where:{order:where, domain:{not:null}},select:{id:true,domain:true,stage:true}}),
    prisma.appSetting.findMany({where:{key:{startsWith:prefix}}}),
  ]);
  const visits = new Map(counts.map(c=>[c.key.slice(prefix.length), Number(c.value)]));
  return Response.json(summarize(tasks, visits),{headers:{"Cache-Control":"private, no-store"}});
}

export async function POST(req:Request) {
  const {user,status} = await directoryAccess();
  if (!user || !isAdminUser(user)) return new Response(null,{status:user?403:status});
  if (!req.headers.get("content-type")?.startsWith("application/json")) return new Response(null,{status:415});
  const result=z.object({taskId:z.string().max(128),visits:z.number().int().min(0).max(1e9)}).safeParse(await req.json().catch(()=>null));
  if (!result.success) return new Response(null,{status:400});
  const { taskId,visits } = result.data;
  const task = await prisma.directoryTask.findFirst({where:{id:taskId,stage:"LIVE",order:where},select:{id:true}});
  if (!task) return new Response(null,{status:409});
  const key = prefix + task.id;
  await prisma.appSetting.upsert({where:{key},create:{key,value:visits},update:{value:visits}});
  return Response.json({visits});
}
