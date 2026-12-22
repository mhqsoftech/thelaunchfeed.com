import test from "node:test";
import assert from "node:assert/strict";
import { publicFields, productKey, findListed, listedBody, publishListed, performance as summarize, variantCopy } from "../lib/directory-orders/assistant";

const product = {
  name:"Code editor",brief:"A code editor for TypeScript.",websiteUrl:"https://www.example.org/editor/",
  listing:{category:"Developer tools",tagline:"Write code",contact:"contact@example.org",exclusions:"skip",notes:"private instructions"},
  owner:{email:"private@example.org"},
};
const fields=publicFields(product);
test("public payload and referral analytics exclude private data and distinguish missing reports",()=>{
  assert.equal(fields.contact,product.listing.contact);
  assert.doesNotMatch(JSON.stringify(fields),/private|skip/);
  assert.equal(productKey(product.websiteUrl),productKey("http://example.org/editor?utm_campaign=referral#info"));
  assert.notEqual(productKey(product.websiteUrl),productKey("https://example.org/another"));
  const tasks=["LIVE","SUBMITTED","DECLINED","WORKING","QUEUED"].map((stage,id)=>({id:String(id),stage,domain:"directory.test"}));
  assert.deepEqual(summarize(tasks,new Map([["0",0]])),[{domain:"directory.test",live:1,declined:1,total:3,visits:0,measured:1}]);
  assert.equal(summarize(tasks,new Map())[0].measured,0);
});
test("public API finds existing product and only posts the reviewed profile",async t=>{
  const req=listedBody(fields);
  assert.doesNotMatch(JSON.stringify(req),/contact@|private|skip/);
  let calls=0;
  t.mock.method(globalThis,"fetch",async (url:string,opts:RequestInit)=>{
    calls++;
    assert.equal(new URL(url).origin,"https://listedstartups.com");
    if (opts.method==="POST") {
      assert.deepEqual(JSON.parse(String(opts.body)),req);
      return Response.json({status:"published",profile_url:"/products/editor"},{status:201});
    }
    return Response.json({listings:[{name:"Editor",url:"http://example.org/editor",profile_url:"/products/editor"}]});
  });
  assert.deepEqual(await findListed(fields),{duplicate:true,url:"https://listedstartups.com/products/editor"});
  assert.equal(calls,1);
  assert.equal(await publishListed(fields),"https://listedstartups.com/products/editor");
});
test("description writing keeps contacts and private instructions out of provider requests",async t=>{
  const before=process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY="fixture";
  t.after(()=>{if(before===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=before;});
  const variants={summary:"An editor",pitch:"Write code quickly",useCase:"Edit TypeScript files."};
  t.mock.method(globalThis,"fetch",async (_url:string,opts:RequestInit)=>{
    const body=JSON.parse(String(opts.body));
    assert.equal(body.store,false);
    assert.doesNotMatch(body.messages[1].content,/private|contact@|skip/);
    return Response.json({choices:[{message:{content:JSON.stringify(variants)}}]});
  });
  assert.deepEqual(await variantCopy(fields,"directory.test"),variants);
});
