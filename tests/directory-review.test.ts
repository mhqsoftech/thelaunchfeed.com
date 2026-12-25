import test from "node:test";
import assert from "node:assert/strict";
import prospects from "../lib/directory-orders/prospects.json";
import catalog from "../lib/directory-orders/catalog.json";
import { currentReview, eligibleSites, listingCopy, ready, reviewInput } from "../lib/directory-orders/review";

test("only supported destinations are ready and a review expires after 60 days", () => {
  const now = Date.parse("2026-12-25");
  assert.deepEqual(catalog.filter(ready).map(s => s.domain), ["futuretools.io", "launchingnext.com", "tooltrove.net", "apprater.net", "tools-ai.online", "ainave.com", "businesstoolvault.com", "catchaiinfo.com", "credibleaitools.com", "delv.tools", "digitalhelp.uno", "findtoolz.com", "profittoolsai.com", "thenextai.com", "toolverity.com", "tuvavo.com", "aiforme.wiki", "vonalab.com", "tinystartups.com", "launchy.tools", "aidevtools.dev", "aisaasradar.com", "aitoolpodium.com", "ai-tool.ai", "aicompare.ninja", "prompthive.pages.dev", "askpdf.top", "ecomagenthub.com", "toolfitr.com", "finderlaunch.com", "zearches.com", "aitoolpier.com", "kingy.ai", "discoverthetools.com", "toolportmarket.com", "browse.fyi", "navtools.ai", "toolnest.ai", "shortlistsaas.com", "heresmyai.com", "thetooldirectory.com", "azn8.com", "projecthunt.me", "romanlaunch.com", "saasquirrel.com", "directree.io", "launchmori.com", "discoverlaunches.com", "productsboost.com", "jayde.com", "nocodelist.co", "launchator.com", "launchef.com", "creatortoolslist.com", "worthtotry.com", "spotmy.app", "thefreshbake.com", "promoteindex.com", "launchorbit.co", "saashelf.com", "sohamlaunches.com", "queststack.io", "postlaunchkit.com", "dailylaunch.io", "greateststartups.com", "postyourbuildideas.com", "listicle.fulinlabs.com", "agman.app", "website.show", "shipli.st", "vouchdex.com", "powerfulwebsites.io", "founderbattle.com", "vanetools.com", "saasaur.com", "botpages.net", "listedbyagent.com", "alchemistai.cc", "launchvoid.com", "digitaldany.com", "get-seen.live", "aiteamguide.com", "toolzhunt.com", "seolisting.io", "launchleague.xyz", "spotstartups.com", "openlaunch.co", "simplifyaitools.com", "freeboard.lol", "prkatalog.info", "shiplist.co", "freeaigo.com", "rightagent.ai", "letslaunch.today", "toolhunt.io", "chipjourney.com", "launchsignal.ai", "dailyshipped.com", "launch.ignlab.net", "indieshipped.com", "upstartradar.com", "seailife.com", "tinydebuts.com", "affirmostools.com", "weblisty.net", "ystartups.com", "freesaasdirectories.com", "madelaunch.com", "ithub.directory", "toolscase.com", "applauncher.dev", "landing.gallery", "artificin.com", "ynteractive.com", "aicrazy.org", "launchaijam.com", "sofarbot.com", "gateofai.com", "ainovatools.com", "aiforyourworld.com", "navs.site", "aiatlasdictionary.com", "pickthistool.com", "macbase.app", "aiagents.directory", "mcp.tc", "submitandrank.com", "productsubmitter.com", "listatool.com", "citablehub.com", "shipstage.lol", "saaspic.com", "saaspartout.com", "cheapestalternative.com", "toptool.io", "b2bsaasreviews.com", "thegtmdirectory.com", "ux.tools", "smartbiztools.io", "stackscape.tools", "freeaidirectory.com", "aiagents.org", "launchlist.si", "aicxstack.com", "getindieapps.com", "builtineu.eu", "starstack.eu", "find-extensions.com", "openappscout.com", "smartbusinessdirectory.co.uk", "findesse.com", "shipcircle.dev", "saastore.ai", "trueaitools.com", "aifinderhub.site"]);
  assert.equal(new Set(catalog.map(s => s.domain)).size, 566);
  for (const site of catalog) {
    assert.ok(site.reason && site.source.startsWith("https://"));
    assert.ok(["documented", "screened", "review", "exclude"].includes(site.status));
    assert.equal(ready(currentReview(site, now)), ready(site));
    assert.equal(ready(currentReview(site, now + 60 * 86400000)), false);
  }
  for (const domain of ["startupproject.org", "keeltools.com", "directory.wearefounders.uk", "devpages.io", "getstackdrop.com", "techtrendin.com", "aixplore.in", "buildvoyage.com", "phototoolfinder.com", "desifounder.com", "launchitx.com", "showmysites.com", "aitoolex.com", "productperch.com", "thelaunchdirectory.com", "indietide.com", "showmeyoursaas.com", "microsaasdirectory.com", "submityourai.com", "brandlisted.com", "saaslaunch.ai", "getlaunched.online", "b2bsaasmarket.com", "builtbyme.io", "superpublic.org", "tooloso.com", "listyouridea.com", "zuttolaunch.com", "nextproductlist.com"]) {
    assert.equal(catalog.find(s => s.domain === domain)?.status, "exclude");
  }
});

test("match audience and respect duplicate domains, explicit exclusions and the product itself", () => {
  const order = { websiteUrl: "https://example.org", listing: { category: "AI" }, tasks: [{ id:"one", domain:"businesstoolvault.com" }] };
  const available = (id: string, exclusions = "") =>
    eligibleSites(catalog.filter(site=>["toolverity.com","businesstoolvault.com"].includes(site.domain)), { ...order, listing: { ...order.listing, exclusions } }, id).map(s => s.domain);
  assert.deepEqual(available("one"), ["toolverity.com","businesstoolvault.com"]);
  assert.deepEqual(available("two"), ["toolverity.com"]);
  assert.deepEqual(available("two", "Already listed on TOOLVERITY.COM"), []);
  assert.deepEqual(available("two", "Skip ToolVerity"), []);
  assert.deepEqual(eligibleSites(catalog.filter(site=>["toolverity.com","businesstoolvault.com"].includes(site.domain)), { ...order, websiteUrl: "https://www.toolverity.com" }, "two"), []);
});

test("directory approval needs all confirmations and a public, same-domain source", () => {
  const item = { domain: "www.acme.org", url: "https://acme.org/submit", source: "https://www.acme.org/terms",
    name: "Acme", reason: "Public submissions for developer SDKs", tags: "developers",
    quality: true, representative: true, free: true };
  assert.equal(reviewInput.parse(item).domain, "acme.org");
  for (const change of [{ quality:false }, { representative:false }, { free:false }, { url:"https://[" },
    { source: "https://unrelated.org" }, { source:"https://acme.org/?session=123" }, { url: "javascript:alert(1)" }]) {
    assert.equal(reviewInput.safeParse({ ...item, ...change }).success, false);
  }
});

test("clipboard helpers only expose public listing data", () => {
  const copy = listingCopy({ name:"Acme", websiteUrl:"https://acme.org", brief:"A developer SDK", assetUrl:null,
    listing: { notes:"internal", exclusions:"private", contact:"hello@acme.org" } });
  assert.deepEqual(copy.map(pair => pair[1]), ["Acme", "https://acme.org", "A developer SDK", "hello@acme.org"]);
});

test("unreviewed leads stay out of the assignable library", () => {
  const domains = new Set(catalog.map(site => site.domain));
  for (const lead of prospects) {
    assert.equal(domains.has(lead.domain), false);
    domains.add(lead.domain);
    const url = new URL(lead.url);
    assert.equal(url.protocol, "https:");
    assert.equal(url.hostname.replace(/^www\./, ""), lead.domain);
    assert.equal(url.search, "");
  }
});
