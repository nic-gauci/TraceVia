import { NextResponse } from "next/server";
import { logSourceCheckFailure } from "../../lib/server-log";
import { getSupabaseAdmin } from "../../lib/supabase-server";
import { screenUNConsolidatedXml, unRecordCountValid } from "../../lib/un-sanctions";

export const dynamic="force-dynamic";
const UN_XML="https://scsanctions.un.org/resources/xml/en/consolidated.xml";
const MT_API="https://assetrecovery.mt/wp-admin/admin-ajax.php";
// A healthy result is reused for five minutes. A failure is rechecked after 30 seconds,
// so one slow publisher response does not show a source as unavailable for five minutes.
const CACHE_MS=5*60*1000;
const FAILURE_CACHE_MS=30*1000;
const RETRY_DELAY_MS=1000;
// The UN list is a 2.2 MB file behind a redirect to Azure storage. Downloads took 11–23 s in
// November 2026, so 15 s timed out while the source was fine. Malta answers in under a second.
const UN_TIMEOUT_MS=45*1000;
const DEFAULT_TIMEOUT_MS=15*1000;
type HealthItem={status:"ready"|"attention"|"unavailable";healthy:boolean;refreshAttention?:boolean;lastUpdated:string|null;lastSuccessfulDownload?:string|null;checkedAt:string;ageHours:number|null;rowCount:number;message:string;version?:string|null;timedOut?:boolean};
let liveCache:{at:number;ttl:number;unConsolidated:HealthItem;maltaArb:HealthItem}|undefined;

async function checkedFetch(url:string,options?:RequestInit,timeoutMs=DEFAULT_TIMEOUT_MS){
  const response=await fetch(url,{...options,cache:"no-store",signal:AbortSignal.timeout(timeoutMs),headers:{"User-Agent":"Tracevia/1.0 source-health-monitor",...(options?.headers||{})}});
  if(!response.ok)throw new Error(`Source returned ${response.status}`);
  return response.text();
}

async function checkUN(checkedAt:string):Promise<HealthItem>{
  try{
    const xml=await checkedFetch(UN_XML,undefined,UN_TIMEOUT_MS);
    if(xml.length<100_000)throw new Error("Response failed size validation");
    const people=screenUNConsolidatedXml(xml,"health-check-no-match","person"),entities=screenUNConsolidatedXml(xml,"health-check-no-match","business");
    const generatedAt=people.generatedAt||entities.generatedAt||null,ageHours=generatedAt?(Date.now()-new Date(generatedAt).getTime())/3_600_000:null;
    const healthy=Boolean(generatedAt)&&ageHours!==null&&Number.isFinite(ageHours)&&unRecordCountValid(people.recordCount,"person")&&unRecordCountValid(entities.recordCount,"business"),refreshAttention=healthy&&ageHours!>48;
    return{status:healthy?(refreshAttention?"attention":"ready"):"unavailable",healthy,refreshAttention,lastUpdated:generatedAt,checkedAt,ageHours:ageHours===null?null:Math.round(ageHours*10)/10,rowCount:people.recordCount+entities.recordCount,message:healthy?(refreshAttention?`The latest publisher dataset validated (${people.recordCount+entities.recordCount} records), but the scheduled refresh confirmation is overdue.`:`Latest publisher dataset validated (${people.recordCount+entities.recordCount} records).`):"The UN list is missing or failed validation.",version:generatedAt};
  }catch(error){return{status:"unavailable",healthy:false,lastUpdated:null,checkedAt,ageHours:null,rowCount:0,message:error instanceof Error?error.message:"UN source check failed",timedOut:isTimeout(error)}}
}

async function checkMalta(checkedAt:string):Promise<HealthItem>{
  try{
    const body=new URLSearchParams({action:"get_court_orders_paginated",name:"",draw:"1",start:"0",length:"1",compilation:"",idno:"",year:""});
    const text=await checkedFetch(MT_API,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
    const payload=JSON.parse(text) as {data?:unknown;draw?:unknown;recordsTotal?:unknown;recordsFiltered?:unknown};
    const rowCount=Number(payload.recordsTotal??payload.recordsFiltered);
    const healthy=Array.isArray(payload.data)&&typeof payload.draw==="number"&&Number.isFinite(rowCount);
    return{status:healthy?"ready":"unavailable",healthy,lastUpdated:null,checkedAt,ageHours:null,rowCount:healthy?rowCount:0,message:healthy?`Live publisher response validated (${rowCount} published records).`:"The live publisher response failed validation.",version:"live query"};
  }catch(error){return{status:"unavailable",healthy:false,lastUpdated:null,checkedAt,ageHours:null,rowCount:0,message:error instanceof Error?error.message:"Malta source check failed",timedOut:isTimeout(error)}}
}

const isTimeout=(error:unknown)=>(error as {name?:unknown}|null)?.name==="TimeoutError";

/**
 * Runs a live source check, and once more after a short pause if it fails, logging each failure.
 * A source with a long timeout is not retried after timing out, so the status line never waits
 * for two full timeouts.
 */
async function checkWithRetry(source:string,check:(checkedAt:string)=>Promise<HealthItem>,checkedAt:string,retryAfterTimeout=true){
  const first=await check(checkedAt);
  if(first.healthy)return first;
  logSourceCheckFailure(source,1,first.message);
  if(first.timedOut&&!retryAfterTimeout)return first;
  await new Promise(resolve=>setTimeout(resolve,RETRY_DELAY_MS));
  const second=await check(checkedAt);
  if(!second.healthy)logSourceCheckFailure(source,2,second.message);
  return second;
}

async function liveHealth(checkedAt:string){
  if(liveCache&&Date.now()-liveCache.at<liveCache.ttl)return liveCache;
  const [unConsolidated,maltaArb]=await Promise.all([checkWithRetry("unConsolidated",checkUN,checkedAt,false),checkWithRetry("maltaArb",checkMalta,checkedAt)]);
  liveCache={at:Date.now(),ttl:unConsolidated.healthy&&maltaArb.healthy?CACHE_MS:FAILURE_CACHE_MS,unConsolidated,maltaArb};
  return liveCache;
}

export async function GET(){
  const time=new Date().toISOString();
  try{
    const [{data,error},live]=await Promise.all([
      getSupabaseAdmin().from("source_snapshots").select("source_key,status,refreshed_at,source_last_modified,row_count,checksum_sha256").in("source_key",["eu_consolidated","eu_official_journal"]),
      liveHealth(time),
    ]);
    const statusFor=(key:string,minRows:number):HealthItem=>{const source=data?.find(item=>item.source_key===key),refreshedAt=source?.refreshed_at?new Date(source.refreshed_at).getTime():NaN,ageHours=Number.isFinite(refreshedAt)?(Date.now()-refreshedAt)/3_600_000:null,healthy=!error&&source?.status==="ready"&&Number.isFinite(refreshedAt)&&Number(source.row_count)>=minRows&&Boolean(source.checksum_sha256),refreshAttention=healthy&&ageHours!>48;return{status:healthy?(refreshAttention?"attention":"ready"):"unavailable",lastUpdated:source?.source_last_modified||null,lastSuccessfulDownload:source?.refreshed_at||null,checkedAt:time,ageHours:ageHours===null?null:Math.round(ageHours*10)/10,rowCount:Number(source?.row_count)||0,version:source?.checksum_sha256||null,healthy,refreshAttention,message:healthy?(refreshAttention?`Latest successful snapshot validated (${Number(source?.row_count)||0} records), but the scheduled refresh confirmation is overdue.`:`Latest refresh confirmed (${Number(source?.row_count)||0} records).`):"The latest snapshot is unavailable. Check the scheduled sync."}};
    const euConsolidated=statusFor("eu_consolidated",500),euOfficialJournal=statusFor("eu_official_journal",10);
    const sources={euConsolidated,euOfficialJournal,unConsolidated:live.unConsolidated,maltaArb:live.maltaArb};
    const sourceHealthy=Object.values(sources).every(source=>source.healthy);
    const refreshAttention=Object.values(sources).some(source=>source.refreshAttention);
    return NextResponse.json({status:sourceHealthy?(refreshAttention?"attention":"ok"):"degraded",service:"tracevia",time,sources},{status:sourceHealthy?200:503,headers:{"Cache-Control":"no-store"}});
  }catch{
    const unavailable={status:"unavailable" as const,healthy:false,lastUpdated:null,checkedAt:time,ageHours:null,rowCount:0,message:"Source health check failed."};
    return NextResponse.json({status:"degraded",service:"tracevia",time,sources:{euConsolidated:unavailable,euOfficialJournal:unavailable,unConsolidated:unavailable,maltaArb:unavailable}},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
