import { prisma } from "@/lib/db";
import { isAdminUser } from "@/lib/auth";
import { directoryAccess } from "@/lib/directory-orders/access";
import { getCatalog } from "@/lib/directory-orders/catalog";
import { eligibleSites } from "@/lib/directory-orders/review";
import { listingInput } from "@/lib/directory-orders/validation";
import { submitted } from "@/lib/directory-orders/shared";
import { isSimulation, previousDomains } from "@/lib/directory-orders/history";
import { findListed, listed, listedBody, productKey, publicFields, publishListed, toolRequest, variantCopy } from "@/lib/directory-orders/assistant";

const fail = (error:string,status=400)=>Response.json({error},{status});
const json = (value:unknown)=>Response.json(value,{headers:{"Cache-Control":"private, no-store"}});

export async function POST(request: Request) {
  const {user,status}=await directoryAccess();
  if(!user || !isAdminUser(user)) return fail("Sign in as an admin.",user?403:status);
  if(!request.headers.get("content-type")?.startsWith("application/json")) return fail("Expected JSON.",415);
  const parsed=toolRequest.safeParse(await request.json().catch(()=>null));
  if(!parsed.success) return fail("Check the selected task.");
  const {action,orderId,taskId,domain,version,confirmed,variant}=parsed.data;
  const order=await prisma.directoryOrder.findFirst({
    where:{id:orderId,status:"PAID"},
    select:{id:true,websiteUrl:true,name:true,brief:true,listing:true,productId:true,
      tasks:{select:{id:true,domain:true,stage:true,version:true}}},
  });
  const task=order?.tasks.find(t=>t.id===taskId);
  if(!order || !task || submitted(task.stage) || task.version!==version) return fail("Reopen the active task.",409);
  const listing=listingInput.safeParse(order.listing).data;
  const site=eligibleSites(await getCatalog(),{...order,listing},task.id).find(s=>s.domain===domain);
  if(!site) return fail("Select an eligible reviewed directory.",409);
  if((await previousDomains(order)).includes(domain)) return fail("Another order already used or reserved this directory.",409);
  const fields=publicFields(order);
  if(action==="fields") {
    return json({fields:variant ? {...fields,description:variant} : fields,url:site.url,domain,taskId,orderId,version});
  }
  if(action==="variants"){
    try { return json(await variantCopy(fields,domain)); }
    catch { return fail("Could not generate descriptions. Check the OpenAI configuration or use the original.",503); }
  }
  if(domain!==listed) return fail("Use this site’s manual submission form.");
  if(variant) fields.description=variant;
  const key="directory.publish."+listed+"."+encodeURIComponent(productKey(fields.website)).slice(0,500);
  const existing=await prisma.appSetting.findUnique({where:{key}});
  if(existing) return json({duplicate:true,url:typeof existing.value==="string"?existing.value:null});
  try {
    const check=await findListed(fields);
    if(check.duplicate) return json(check);
    const body=listedBody(fields);
    if(action==="check") return json({body,simulation:isSimulation(order.productId)});
    if(!confirmed || isSimulation(order.productId)) return fail("Publishing requires a confirmed non-test order.",403);
    // Keep the reservation on an uncertain response. A retry must not publish twice.
    const claim=await prisma.appSetting.createMany({data:[{key,value:{orderId,taskId}}],skipDuplicates:true});
    if (!claim.count) return fail("This product is already being processed.",409);
    const url=await publishListed(fields);
    await prisma.appSetting.update({where:{key},data:{value:url}});
    return json({url});
  } catch {
    return fail("Unable to confirm the API response. Check the directory directly before retrying.",502);
  }
}
