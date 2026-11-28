import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { headScript, sidebarKey } from "../app/lib/head-script.ts";

/** Runs the real head script against a stub page with the given saved storage. */
function runHeadScript(stored) {
  const documentElement = { dataset: {}, style: {} };
  vm.runInNewContext(headScript, {
    document: { documentElement },
    localStorage: { getItem: key => stored[key] ?? null, key: () => null, length: 0 },
    matchMedia: () => ({ matches: false }),
    location: { pathname: "/account", search: "", replace() {} },
    URLSearchParams, JSON, Date,
  });
  return documentElement.dataset;
}

test("a collapsed workspace sidebar is applied before the first paint", () => {
  assert.equal(sidebarKey, "tracevia-sidebar");
  assert.equal(runHeadScript({ [sidebarKey]: "collapsed" }).sidebar, "collapsed");
  assert.equal(runHeadScript({}).sidebar, undefined);
  assert.equal(runHeadScript({ [sidebarKey]: "something-else" }).sidebar, undefined);
});

test("the sidebar toggle names its state and keeps link names for screen readers", async () => {
  const shell = await readFile(new URL("../app/WorkspaceShell.tsx", import.meta.url), "utf8");
  assert.match(shell, /aria-controls="workspace-navigation"/);
  // The toggle sits on the sidebar's edge, not in the header.
  const header = shell.slice(shell.indexOf('<header className="softwareHeader">'), shell.indexOf("</header>"));
  assert.doesNotMatch(header, /sidebarToggle/);
  assert.match(shell, /<div className="softwareSidebar">[\s\S]*<\/nav>[\s\S]*className="sidebarToggle"[\s\S]*<div className="softwareContent">/);
  assert.match(shell, /<nav className="softwareNav" id="workspace-navigation"/);
  assert.match(shell, /aria-expanded=\{collapsed===null\?undefined:!collapsed\}/);
  assert.match(shell, /"Expand sidebar":"Collapse sidebar"/);
  assert.match(shell, /<span className="softwareNavLabel">\{item\.label\}<\/span>/);
  assert.doesNotMatch(shell, /title=\{collapsed\?item\.label/, "the hover preview replaces the slower native tooltip");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  // Collapsed labels become a hover preview. They are transparent, not hidden, so links keep their accessible names.
  const label = css.match(/html\[data-sidebar="collapsed"\] body \.softwareShell \.softwareNavLabel\{([^}]*)\}/)?.[1] ?? "";
  assert.match(label, /opacity:0/);
  assert.doesNotMatch(label, /display:none|visibility:hidden/);
  assert.match(css, /html\[data-sidebar="collapsed"\] body \.softwareShell \.softwareNav a:is\(:hover,:focus-visible\) \.softwareNavLabel\{opacity:1/);
  assert.match(css, /html\[data-sidebar="collapsed"\] body \.softwareShell \.softwareNav\{z-index:15;overflow:visible/, "the sidebar must not clip the preview");
});
