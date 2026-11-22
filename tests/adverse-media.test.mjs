import assert from "node:assert/strict";
import test from "node:test";
import { searchAdverseMedia } from "../app/lib/adverse-media.ts";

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
  await assert.rejects(searchAdverseMedia("Example Person", "test-token"), /provider unavailable/i);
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
