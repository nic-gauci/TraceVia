import assert from "node:assert/strict";
import test from "node:test";
import { savedReviewDraft, hasUnsavedReview } from "../app/lib/review-draft.js";

test("fresh and legacy screenings open a clean editor without carrying a previous decision",()=>{
  for(const review_status of [undefined,"unreviewed","closed_no_match"]){
    const record={review_status};
    assert.deepEqual(savedReviewDraft(record),{status:"under_review",notes:"",identifiers:"",dueDate:""});
    assert.equal(hasUnsavedReview(record,savedReviewDraft(record)),false);
  }
});
test("every changed review field protects the PDF until that exact draft is saved",()=>{
  const record={review_status:"under_review",review_notes:"Evidence has been compared with the official record.",review_identifiers:"Registration number",review_due_at:"2026-12-02T16:00:00Z"};
  const draft=savedReviewDraft(record);
  for(const change of [{status:"false_positive"},{notes:"Different evidence was reviewed."},{identifiers:"DOB"},{dueDate:"2026-12-03"}]){
    assert.equal(hasUnsavedReview(record,{...draft,...change}),true);
  }
  assert.equal(hasUnsavedReview(record,{...draft,notes:` ${draft.notes} `}),false);
  assert.equal(hasUnsavedReview(null,draft),false);
  const edited={...draft,status:"escalated",notes:"New evidence warrants escalation."};
  const saved={...record,review_status:edited.status,review_notes:edited.notes};
  assert.equal(hasUnsavedReview(saved,edited),false);
});
