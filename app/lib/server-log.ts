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
