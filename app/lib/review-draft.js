const editableOutcomes = new Set(["under_review", "false_positive", "confirmed_match", "more_information_required", "escalated"]);

/** Derive editor values from a saved record without carrying another case's draft. */
export function savedReviewDraft(record) {
  return {
    status: editableOutcomes.has(record?.review_status) ? record.review_status : "under_review",
    notes: record?.review_notes || "",
    identifiers: record?.review_identifiers || "",
    dueDate: record?.review_due_at?.slice(0, 10) || "",
  };
}

/** Compare the editable values, treating server-trimmed whitespace as unchanged. */
export function hasUnsavedReview(record, draft) {
  if (!record) return false;
  const saved = savedReviewDraft(record);
  return draft.status !== saved.status || draft.notes.trim() !== saved.notes.trim()
    || draft.identifiers.trim() !== saved.identifiers.trim() || draft.dueDate !== saved.dueDate;
}
