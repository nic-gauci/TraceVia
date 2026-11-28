import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("review editors close after a successful save and keep the confirmation visible", async () => {
  const [result, review, account, history] = await Promise.all([read("../app/screening/page.tsx"), read("../app/screening/ResultReview.tsx"), read("../app/account/page.tsx"), read("../app/account/HistoryPanel.tsx")]);
  assert.match(result, /setReviewNotice\("Review decision saved to the audit trail\."\);setReviewOpen\(false\);/);
  // The confirmation sits after the editor, so closing the editor does not hide it.
  assert.match(review, /<\/div>\n\s*\{reviewNotice&&<p className="resultReviewNotice"/);
  assert.match(account, /setNotice\("Review decision saved and added to the audit trail\."\);setReviewingId\(""\);/);
  assert.doesNotMatch(account, /await beginReview\(\{\.\.\.record,\.\.\.payload\.review\},true\)/, "the editor must not reopen after saving");
  assert.match(history, /closest\("details"\) as HTMLDetailsElement\|null\)\?\.removeAttribute\("open"\)/, "the actions menu closes once an option is chosen");
});

test("client file forms clear after a successful save", async () => {
  const [panels, page] = await Promise.all([read("../app/workspace/ClientPanels.tsx"), read("../app/workspace/page.tsx")]);
  assert.match(panels, /notes:f\.get\("notes"\)\}\)\)\{form\.reset\(\);setScores\(\[\]\);setOverrides\(\[\]\)\}/);
  assert.match(page, /if\(await mutate\("stage",\{stage:f\.get\("stage"\),notes:f\.get\("notes"\)\}\)\)form\.reset\(\)/);
});
