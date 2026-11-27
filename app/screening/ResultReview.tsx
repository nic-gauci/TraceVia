import type { Dispatch, SetStateAction } from "react";
import type { SavedScreening } from "../lib/screening";
import { reviewValidationMessage, type ReviewDisposition } from "./types";

type Setter<T>=Dispatch<SetStateAction<T>>;
type Props={
  currentRecord:SavedScreening|null;reviewOpen:boolean;setReviewOpen:Setter<boolean>;reviewStatus:ReviewDisposition;setReviewStatus:Setter<ReviewDisposition>;
  reviewNotes:string;setReviewNotes:Setter<string>;reviewIdentifiers:string;setReviewIdentifiers:Setter<string>;reviewDueAt:string;setReviewDueAt:Setter<string>;
  reviewBusy:boolean;reportLoading:boolean;reviewDirty:boolean;reviewNotice:string;setReviewNotice:Setter<string>;saveResultReview:()=>Promise<void>;
};

/** The human review decision recorded against a saved screening result. */
export default function ResultReview({currentRecord,reviewOpen,setReviewOpen,reviewStatus,setReviewStatus,reviewNotes,setReviewNotes,reviewIdentifiers,setReviewIdentifiers,reviewDueAt,setReviewDueAt,reviewBusy,reportLoading,reviewDirty,reviewNotice,setReviewNotice,saveResultReview}:Props){
  return <section className="resultSection resultReviewSection">
        <button type="button" className="resultReviewToggle" aria-expanded={reviewOpen} aria-controls="screening-review-editor" onClick={()=>setReviewOpen(open=>!open)}><span><small className="panelKicker">REVIEW DECISION</small><strong>{currentRecord?.review_status&&currentRecord.review_status!=="unreviewed"?currentRecord.review_status.replaceAll("_"," "):"Record review decision"}</strong></span><b>{reviewOpen?"Close editor":"Open editor"} →</b></button>
        <div className="resultReviewEditor" id="screening-review-editor" hidden={!reviewOpen}>
          <fieldset className="reviewFields" disabled={reviewBusy||reportLoading}><legend className="srOnly">Review decision details</legend><label>Outcome<select value={reviewStatus} onChange={event=>setReviewStatus(event.target.value as typeof reviewStatus)}><option value="under_review">Under review</option><option value="more_information_required">More information required</option><option value="false_positive">False positive</option><option value="confirmed_match">Confirmed match</option><option value="escalated">Escalated</option></select></label><label>Review due date <span>Optional</span><input type="date" value={reviewDueAt} onChange={event=>setReviewDueAt(event.target.value)}/></label><label>Identifiers checked<textarea rows={3} maxLength={2000} required value={reviewIdentifiers} onChange={event=>{setReviewIdentifiers(event.target.value);setReviewNotice("")}} placeholder="DOB, nationality, ID or registration number—or why none were available…"/></label><label>Evidence and reasoning<textarea rows={5} minLength={20} maxLength={4000} required value={reviewNotes} onChange={event=>{setReviewNotes(event.target.value);setReviewNotice("")}} placeholder="Explain the evidence considered and why this disposition is appropriate…"/></label></fieldset>
          <div className="reviewActions"><small className={reviewValidationMessage(reviewNotes,reviewIdentifiers)==="Ready to save to the audit trail."?"reviewReady":"reviewRequired"}>{reviewValidationMessage(reviewNotes,reviewIdentifiers)}</small><button type="button" disabled={reviewBusy||reportLoading||!reviewDirty} onClick={saveResultReview}>{reviewBusy?"Saving…":"Save review decision"}</button></div>
          {reviewNotice&&<p className="resultReviewNotice" role="status">{reviewNotice}</p>}
        </div>
      </section>;
}
