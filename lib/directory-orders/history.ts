import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { productKey } from "./assistant";
import { testProducts } from "./payment";

export function isSimulation(productId: string) {
  return Object.values(testProducts).includes(productId);
}

export async function previousDomains(order: {id:string;websiteUrl:string;productId:string}, db:Prisma.TransactionClient = prisma) {
  const key = productKey(order.websiteUrl);
  const rows = await db.directoryTask.findMany({
    where:{domain:{not:null},stage:{in:["WORKING","SUBMITTED","LIVE","DECLINED"]},
      order:{id:{not:order.id}, websiteUrl:{contains:key.split("/")[0],mode:"insensitive"}}},
    select:{domain:true,order:{select:{websiteUrl:true,productId:true}}},
  });
  return [...new Set(rows.flatMap(row=>row.domain && isSimulation(row.order.productId)===isSimulation(order.productId)
    && productKey(row.order.websiteUrl)===key ? [row.domain] : []))];
}
