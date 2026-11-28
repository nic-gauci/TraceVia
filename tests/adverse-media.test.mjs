import assert from "node:assert/strict";
import test from "node:test";
import { searchAdverseMedia, withoutLegalSuffix } from "../app/lib/adverse-media.ts";

test("searches by name and returns unique, safe article links", async context => {
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin, "https://api.search.brave.com");
    assert.match(url.searchParams.get("q"), /^"Example Person" /);
    assert.equal(options.headers["X-Subscription-Token"], "test-token");
    assert.equal(options.cache, "no-store");
    return Response.json({ type: "search", web: { results: [
      { title: "Example article", description: "Example Person was mentioned in a fraud investigation.", url: "https://www.example.com/article", page_age: "2026-11-12T00:00:00" },
      { title: "Example Person duplicate", url: "https://www.example.com/article#section" },
      { title: "Example Person unsafe", url: "javascript:alert(1)" },
      { title: "Example Person invalid", url: "invalid" },
    ] } });
  });
  assert.deepEqual(await searchAdverseMedia("Example Person", "test-token"), [
    { title: "Example article", url: "https://www.example.com/article", publisher: "example.com", date: "2026-11-12" },
  ]);
});

test("distinguishes an empty search from a provider outage", async context => {
  const fetchMock = context.mock.method(globalThis, "fetch", async () => Response.json({ type: "search" }));
  assert.deepEqual(await searchAdverseMedia("Example Person", "test-token"), []);
  fetchMock.mock.mockImplementation(async () => new Response(null, { status: 429 }));
  await assert.rejects(searchAdverseMedia("Example Person", "test-token"), /provider unavailable \(HTTP 429\)/i);
});


test("drops relaxed-query topic pages and unrelated names while retaining name mentions", async context => {
  context.mock.method(globalThis,"fetch",async()=>Response.json({type:"search",web:{results:[
    {title:"National money laundering guidance",description:"General financial crime news.",url:"https://example.com/topic"},
    {title:"Different company fraud case",description:"A different subject was mentioned.",url:"https://example.com/other"},
    {title:"José <strong>García</strong> - court report",url:"https://example.com/name"},
    {title:"Court report",description:"A filing about JOSE GARCIA.",url:"https://example.com/excerpt"},
    {title:"Jose Garciason - unrelated person",url:"https://example.com/prefix"},
  ]}}));
  assert.deepEqual((await searchAdverseMedia("Jose Garcia","test-token")).map(article=>article.url),["https://example.com/name","https://example.com/excerpt"]);
});

test("empty names do not trigger a broad search", async context => {
  const mock=context.mock.method(globalThis,"fetch",async()=>{throw new Error("Should not search");});
  assert.deepEqual(await searchAdverseMedia(' "  ',"test-token"),[]);
  assert.equal(mock.mock.callCount(),0);
});

test("middle names search both full and shorter person names without accepting unrelated surnames",async context=>{
 context.mock.method(globalThis,"fetch",async url=>{
  const query=url.searchParams.get("q");
  assert.match(query,/"Pavel Alekseevich CHERNYSHOV" OR "Pavel CHERNYSHOV"/);
  return Response.json({type:"search",web:{results:[
   {title:"Pavel Chernyshov court report",url:"https://example.com/short"},
   {title:"Pavel Alekseevich Chernyshov report",url:"https://example.com/full"},
   {title:"Pavel Chernyshovson court report",url:"https://example.com/wrong"},
  ]}});
 });
 const result=await searchAdverseMedia("Pavel Alekseevich CHERNYSHOV","token");
 assert.equal(result.length,2);
 assert.equal(result[0].matchedName,"Pavel CHERNYSHOV");
 assert.equal(result[1].matchedName,undefined);
});

test("business names are not shortened to first and last words",async context=>{
 context.mock.method(globalThis,"fetch",async url=>{
  assert.match(url.searchParams.get("q"),/^\("Example Trading Limited" OR "Example Trading"\) /);
  return Response.json({type:"search",web:{results:[{title:"Example Limited fraud",url:"https://example.com/wrong"}]}});
 });
 assert.deepEqual(await searchAdverseMedia("Example Trading Limited","token","business"),[]);
});

test("company names are also searched and matched without their legal form",async context=>{
 context.mock.method(globalThis,"fetch",async url=>{
  assert.match(url.searchParams.get("q"),/^\("Pilatus Bank plc" OR "Pilatus Bank"\) /);
  return Response.json({type:"search",web:{results:[
   {title:"Pilatus Bank licence withdrawn",url:"https://example.com/short"},
   {title:"Pilatus Bank plc annual report",url:"https://example.com/full"},
   {title:"Pilatus Banking app review",url:"https://example.com/wrong"},
  ]}});
 });
 const result=await searchAdverseMedia("Pilatus Bank plc","token","business");
 assert.deepEqual(result.map(article=>[article.url,article.matchedName]),[["https://example.com/short","Pilatus Bank"],["https://example.com/full",undefined]]);
});

test("legal forms are removed only when a distinctive name remains",()=>{
 assert.equal(withoutLegalSuffix("Valletta Marine Supplies Ltd"),"Valletta Marine Supplies");
 assert.equal(withoutLegalSuffix("Example Holdings Co. Ltd"),"Example Holdings");
 assert.equal(withoutLegalSuffix("Wirecard AG"),null,"a single remaining word is too broad to search alone");
 assert.equal(withoutLegalSuffix("Bank of Valletta p.l.c."),"Bank of Valletta");
 assert.equal(withoutLegalSuffix("Global Ltd"),null,"one generic word is not searched alone");
 assert.equal(withoutLegalSuffix("Smith & Co"),null);
 assert.equal(withoutLegalSuffix("Bank of USA"),null,"a word ending in a suffix's letters is kept");
 assert.equal(withoutLegalSuffix("Valletta Marine Supplies"),null);
});
