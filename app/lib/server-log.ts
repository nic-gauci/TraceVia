export function logServerError(context:string,error:unknown){
  const incidentId=crypto.randomUUID();
  const errorName=error instanceof Error?error.name:"UnknownError";
  console.error(JSON.stringify({level:"error",event:"tracevia.server_error",context,incidentId,errorName,occurredAt:new Date().toISOString()}));
  return incidentId;
}

/**
 * Source health checks never include a subject's name, so the failure reason
 * (status code, timeout, validation message) is safe to log and is what an
 * operator needs to tell a publisher outage from a one-off network error.
 */
export function logSourceCheckFailure(source:string,attempt:number,reason:string){
  console.warn(JSON.stringify({level:"warn",event:"tracevia.source_check_failed",source,attempt,reason:reason.slice(0,200),occurredAt:new Date().toISOString()}));
}

/**
 * Automatic adverse-media search fails quietly to the reviewer ("Web search unavailable"), so
 * the failing step is logged for the operator. Only the step and a reason built from status
 * codes and error names are logged: never the subject's name, the query or the results.
 */
export function logAdverseMediaFailure(step:string,reason:string){
  console.warn(JSON.stringify({level:"warn",event:"tracevia.adverse_media_failed",step,reason:reason.slice(0,200),occurredAt:new Date().toISOString()}));
}
