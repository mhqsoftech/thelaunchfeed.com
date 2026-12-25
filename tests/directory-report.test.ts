import test from "node:test";
import assert from "node:assert/strict";
import { deliverCompletion } from "../lib/directory-orders/completion";
import { submissionCsv, reportFilename } from "../lib/directory-orders/report";
import { cmsUpdate, listingInput } from "../lib/directory-orders/validation";
import { resolveCmsRecipient } from "../lib/directory-orders/settings";
import { publicFields } from "../lib/directory-orders/assistant";
import { listingCopy } from "../lib/directory-orders/review";

const recorded = new Date("2026-10-10T22:00:00Z");
function example(): Parameters<typeof submissionCsv>[0] {
  return {
    name: '=Demo, "Inc"\nApp', quantity: 110, websiteUrl: "https://demo.test",
    tasks: Array.from({length: 110}, (_,i) => {
      const domain = "site-" + (i+1) + ".test";
      return {position:i+1,domain,events:[{
        id:"proof-" + (i+1), domain, createdAt:recorded, hasProof:true, stage:"SUBMITTED", listingUrl:null,
      }]};
    }),
  };
}

test("110 unique proof links, original timestamps, outcome changes and CSV-safe product names", () => {
  const order = example();
  const first = order.tasks[0].events[0];
  order.tasks[0].events.unshift({...first, id:"old",stage:"BLOCKED"});
  order.tasks[0].events.push({...first,id:"live",stage:"LIVE",hasProof:false,listingUrl:"https://site-1.test/app"});
  order.tasks[1].events.push({...order.tasks[1].events[0],id:"decline",stage:"DECLINED",hasProof:false});
  const csv = submissionCsv(order)!;
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length,111);
  assert.equal(new Set(csv.match(/proof\/proof-\d+\?view=1/g)).size,110);
  assert.ok(lines[1].startsWith('"1","\'=Demo, ""Inc"" App"'));
  assert.match(lines[1],/2026-10-10T22:00:00.000Z","Published"/);
  assert.match(lines[1],/https:\/\/site-1.test\/app/);
  assert.match(lines[2],/Declined/);
  assert.match(lines[110],/proof-110/);
  assert.doesNotMatch(csv,/proof\/old/);
});

test("incomplete, duplicate, mismatched, blocked or unproven work cannot produce a report", () => {
  const order = example();
  assert.equal(submissionCsv({...order,tasks:order.tasks.slice(0,109)}),null);
  order.tasks[109].events[0].hasProof = false;
  assert.equal(submissionCsv(order),null);
  order.tasks[109].events[0].hasProof = true;
  order.tasks[109].events[0].stage = "WORKING";
  assert.equal(submissionCsv(order),null);
  order.tasks[109].events[0].stage = "SUBMITTED";
  order.tasks[109].domain = "wrong.test";
  assert.equal(submissionCsv(order),null);
  order.tasks[109].domain = order.tasks[0].domain;
  order.tasks[109].events[0].domain = order.tasks[0].events[0].domain;
  assert.equal(submissionCsv(order),null);
});

test("both completion paths send the same encoded report, and missing evidence prevents delivery", async t => {
  const globalDb = globalThis as typeof globalThis & { prisma?: unknown };
  const previous = globalDb.prisma;
  const key = process.env.RESEND_API_KEY;
  t.after(() => {
    globalDb.prisma = previous;
    if (key === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = key;
  });
  process.env.RESEND_API_KEY = "test-key";
  const order = example();
  let manual = false;
  let sent = 0;
  let status = "";
  globalDb.prisma = {
    directoryLead:{findMany(){}},badgeVerification:{findMany(){}},
    directoryOrder:{
      findMany(){}, updateMany(){},
      findFirst:async ({select}:{select:{tasks?:unknown}}) => select.tasks ? order : {id:"123",quantity:order.quantity,ownerId:"owner"},
    },
    appSetting:{findUnique:async()=>null},automationRule:{findUnique:async()=>({enabled:true})},
    emailLog:{
      findFirst:async()=>({createdAt:recorded,triggerEvent:manual ? "manual":"directory-complete",toEmail:"demo@example.invalid",toUserId:"owner",subject:"Order",html:"Done",meta:{text:"Done"}}),
      update:({data}:{data:{status:string}})=>{status=data.status;},
    },
    $transaction:async()=>{},
  };
  t.mock.method(globalThis,"fetch",async (_url:string,init:RequestInit)=>{
    sent++;
    const email = JSON.parse(String(init.body));
    if (order.quantity === 110) {
      assert.equal(email.attachments.length,1);
      assert.equal(email.attachments[0].filename,reportFilename);
      assert.equal(email.attachments[0].content_type,"text/csv");
      assert.equal(Buffer.from(email.attachments[0].content,"base64").toString("utf8"),submissionCsv(order));
    } else assert.equal(email.attachments,undefined);
    return Response.json({id:"fake-id"});
  });
  const send = () => deliverCompletion({id:"123",logId:"log"});
  assert.deepEqual(await send(),{delivered:true});
  manual = true;
  assert.deepEqual(await send(),{delivered:true});
  order.tasks.pop();
  assert.deepEqual(await send(),{delivered:false});
  assert.equal(status,"FAILED");
  assert.equal(sent,2);
  order.quantity = 50;
  assert.deepEqual(await send(),{delivered:true});
});

test("CMS selection is optional, scoped and excluded from public copy", () => {
  const footerHelp = {platform:"Webflow",scope:"footer-only"};
  const listing = listingInput.parse({footerHelp});
  const product = {name:"Demo",websiteUrl:"https://demo.test",brief:"Example",assetUrl:null,listing};
  assert.doesNotMatch(JSON.stringify([listingCopy(product), publicFields(product)]),/Webflow|footer-only/);
  for (const change of [{platform:"https://token.test"},{scope:"admin"},{password:"test"},{inviteUrl:"secret"}]) {
    assert.equal(listingInput.safeParse({footerHelp:{...footerHelp,...change}}).success,false);
  }
  assert.equal(listingInput.safeParse({}).success,true);
  const env = "cms@example.org";
  assert.equal(resolveCmsRecipient(undefined,env).cmsInviteEmail,env);
  assert.equal(resolveCmsRecipient("other@example.com",env).cmsInviteEmail,"other@example.com");
  assert.equal(resolveCmsRecipient("",env).cmsInviteEmail,"");
  assert.equal(resolveCmsRecipient(undefined,"invalid").cmsInviteEmail,"");
  assert.equal(cmsUpdate.safeParse({cmsInviteEmail:"a@b.org\nBcc: x@example.com"}).success,false);
  assert.equal(cmsUpdate.safeParse({cmsInviteEmail:"customer+cms@domain.dev"}).success,true);
});
