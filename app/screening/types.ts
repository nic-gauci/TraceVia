export type Result = { source:string; sourceClass:string; name:string; type:string; confidence:number; detail:string; meta:string[]; href:string; aliases?:string[];dateOfBirth?:string;nationalities?:string[];identificationNumbers?:string[];matchReason?:string;legalBasis?:string };
export type SourceStatus = { key:string; name:string; status:"complete"|"unavailable"|"review"; count:number; checkedAt:string; message?:string;sourceUrl?:string;version?:string;lastUpdated?:string; snapshotDownloads?:{consolidated:string;journal:string};licence?:string };
export type WebSearch = { term:string; label:string; query:string; href:string };
export type ReviewDisposition="under_review"|"false_positive"|"confirmed_match"|"more_information_required"|"escalated";
export type SourceAvailability="checking"|"available"|"attention"|"degraded";

/** Shared by the review editor and the save handler, so both explain the same missing detail. */
export function reviewValidationMessage(notes:string,identifiers:string){if(identifiers.trim().length<3)return "Add the identifiers you checked, or explain why none were available.";if(notes.trim().length<20)return `Add at least ${20-notes.trim().length} more character${20-notes.trim().length===1?"":"s"} to the evidence and reasoning.`;return "Ready to save to the audit trail."}
