import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {calculateRisk,validateClient,validateItem,validateTemplate,dateValue,uuid,scoreLevel,addMonths,maltaCalendarDate,latestScreening,screeningEvidence,screeningsNeedingReassessment} from '../app/lib/clients.ts';
test('onboarding templates validate questions, deadlines and custom answers',()=>{
  const question={key:'custom_funds',label:'Source of funds',type:'textarea',required:true};
  const input={name:'Business onboarding',questions:[question],tasks:[{title:'Request evidence',kind:'request',due_days:7}]};
  assert.equal(validateTemplate(input).questions[0].required,true);
  assert.throws(()=>validateTemplate({...input,questions:[question,question]}));
  assert.throws(()=>validateTemplate({...input,tasks:[{title:'Task',kind:'task',due_days:-1}]}));
  assert.throws(()=>validateTemplate({...input,questions:[{...question,type:'script'}]}));
  assert.equal(validateClient({name:'Example',subject_type:'person',details:{custom_funds:'Savings'}}).details.custom_funds,'Savings');
});
test('client forms validate identity details and reject malformed inputs',()=>{
  const client=validateClient({name:'  Example Limited ',subject_type:'business',details:{purpose:'Supplier onboarding'},country:'Malta'});
  assert.equal(client.name,'Example Limited');assert.equal(client.details.purpose,'Supplier onboarding');
  assert.throws(()=>validateClient({name:'',subject_type:'person'}));
  assert.throws(()=>validateClient({name:'Example',subject_type:'person',email:'not-an-email'}));
  assert.throws(()=>dateValue('2026-02-30'));assert.equal(dateValue('2028-02-29'),'2028-02-29');
  assert.throws(()=>uuid('123'));assert.equal(uuid('12345678-1234-1234-1234-123456789abc'),'12345678-1234-1234-1234-123456789abc');
});
test('risk calculations retain explainable weights and a version without overriding screening',()=>{
  assert.equal(calculateRisk([0,0,0,0],[25,25,25,25]).score,0);
  assert.equal(calculateRisk([5,5,5,5],[25,25,25,25]).level,'very_high');
  assert.equal(calculateRisk([1,2,3,4],[25,25,25,25]).score,50);
  assert.throws(()=>calculateRisk([6,0,0,0],[25,25,25,25]));
  assert.throws(()=>calculateRisk([0,0,0,0],[10,10,10,10]));
  const item=validateItem({kind:'assessment',title:'Periodic assessment',notes:'Reviewed evidence against our approved internal policy.',policyReference:'Policy v1',scores:[1,2,3,4],weights:[25,25,25,25]});
  assert.equal(item.payload.screeningResultSeparate,true);assert.equal(item.payload.modelVersion,'tracevia-risk-model-v2');
  assert.throws(()=>validateItem({kind:'assessment',title:'Assessment',notes:'short'}));
  assert.throws(()=>validateItem({kind:'relationship',title:'Owner',relationship:'Shareholder',ownership:101}));
});
test('client changes are tenant scoped, version checked and audit logged',async()=>{
  const sql=await readFile(new URL('../supabase/migrations/20260904153312_client_lifecycle_workspace.sql',import.meta.url),'utf8');
  for(const table of ['clients','client_items','client_documents','client_screenings'])assert.match(sql,new RegExp(`alter table public\\.${table} enable row level security`));
  assert.match(sql,/p_version<>c.version/);assert.match(sql,/organisation_id=p_org and user_id=p_actor/);
  assert.match(sql,/assessment_actor=p_actor/);assert.match(sql,/screening\.risk_state='incomplete'/);
  assert.match(sql,/insert into public.audit_events/);
  assert.match(sql,/from public,anon,authenticated/);
});
test('document files remain private and are validated before upload',async()=>{
  const api=await readFile(new URL('../app/api/client-documents/route.ts',import.meta.url),'utf8');
  assert.match(api,/file.size>5242880/);assert.match(api,/file.type!==mime/);
  assert.match(api,/SHA-256/);assert.match(api,/Content-Disposition/);assert.match(api,/application\/octet-stream/);
  assert.match(api,/eq\("organisation_id",context.org\)/);assert.match(api,/if\(auditError\)throw auditError/);
});

const even=[25,25,25,25];
test('risk scores use the framework bands, with Very high above 80',()=>{
  assert.deepEqual([40,41,60,61,80,81].map(scoreLevel),['low','medium','medium','high','high','very_high']);
  assert.equal(calculateRisk([2,2,2,2],even).level,'low');
  assert.equal(calculateRisk([3,3,3,3],even).level,'medium');
  assert.equal(calculateRisk([4,4,4,4],even).level,'high');
  assert.equal(calculateRisk([4,4,4,4],even).dueDiligence,'Enhanced due diligence');
});
test('mandatory overrides raise a rating to their minimum and never lower it',()=>{
  const pep=calculateRisk([1,1,1,1],even,['pep']);
  assert.equal(pep.score,20);assert.equal(pep.scoreLevel,'low');assert.equal(pep.level,'very_high');
  assert.deepEqual(pep.overrides,['pep']);assert.match(pep.dueDiligence,/approval by an owner or admin/);
  for(const key of ['fatf_call_for_action','law_enforcement'])assert.equal(calculateRisk([0,0,0,0],even,[key]).level,'very_high',key);
  for(const key of ['high_risk_country','cash_intensive','no_ownership_register','verified_adverse_media'])assert.equal(calculateRisk([0,0,0,0],even,[key]).level,'high',key);
  assert.equal(calculateRisk([5,5,5,5],even,['cash_intensive']).level,'very_high','a High override never lowers a Very high score');
  assert.throws(()=>calculateRisk([1,1,1,1],even,['unknown']));
  assert.throws(()=>calculateRisk([1,1,1,1],even,['pep','pep']));
  assert.throws(()=>calculateRisk([1,1,1,1],even,'pep'));
});
test('a 5 on any single factor keeps the client at least High',()=>{
  const result=calculateRisk([5,0,0,0],even);
  assert.equal(result.score,25);assert.equal(result.scoreLevel,'low');assert.equal(result.level,'high');
  assert.deepEqual(result.factorsAtMaximum,['Geography']);
});
test('each rating sets the next review date from the assessment date',()=>{
  assert.equal(calculateRisk([1,1,1,1],even,[],'2026-08-31').nextReviewDue,'2031-08-31');
  assert.equal(calculateRisk([3,3,3,3],even,[],'2026-08-31').nextReviewDue,'2029-08-31');
  assert.equal(calculateRisk([4,4,4,4],even,[],'2026-08-31').nextReviewDue,'2027-08-31');
  assert.equal(calculateRisk([1,1,1,1],even,['pep'],'2026-08-31').nextReviewDue,'2027-02-28');
  assert.equal(addMonths('2027-08-31',6),'2028-02-29');
  assert.equal(maltaCalendarDate(new Date('2026-11-27T23:30:00Z')),'2026-11-28','Malta is an hour ahead of UTC in winter');
});
test('saved assessments are rated on the server from the scores and overrides sent',()=>{
  const item=validateItem({kind:'assessment',title:'Onboarding assessment',notes:'Director is a foreign PEP; enhanced checks completed.',policyReference:'Policy v2',scores:[1,1,1,1],weights:even,overrides:['pep'],level:'low'});
  assert.equal(item.payload.level,'very_high');assert.deepEqual(item.payload.overrides,['pep']);
  assert.match(String(item.payload.nextReviewDue),/^\d{4}-\d{2}-\d{2}$/);
  assert.throws(()=>validateItem({kind:'assessment',title:'Assessment',notes:'Reviewed against our internal policy.',policyReference:'Policy v2',scores:[1,1,1,1],weights:even,overrides:['made_up']}));
});

const linked=(id,review_status,checked_at,reviewed_at=null)=>({id,case_reference:`TRV-${id}`,risk_state:'review',review_status,checked_at,match_count:1,reviewed_at});
test('the assessment shows and records the newest linked screening',()=>{
  const older=linked('1','false_positive','2026-10-01T09:00:00+00:00'),newer=linked('2','under_review','2026-11-20T09:00:00+00:00');
  assert.equal(latestScreening([older,newer]).id,'2');
  assert.equal(latestScreening([]),null);
  assert.deepEqual(screeningEvidence(newer),{id:'2',caseReference:'TRV-2',riskState:'review',reviewStatus:'under_review',checkedAt:'2026-11-20T09:00:00+00:00',matchCount:1});
  assert.equal(screeningEvidence(null),null);
});
test('a confirmed or escalated review after the latest assessment asks for a new one',()=>{
  const assessedAt='2026-11-10T12:00:00+00:00';
  const confirmedAfter=linked('a','confirmed_match','2026-11-01T09:00:00+00:00','2026-11-15T09:00:00+00:00');
  const escalatedBefore=linked('b','escalated','2026-11-01T09:00:00+00:00','2026-11-05T09:00:00+00:00');
  const falsePositiveAfter=linked('c','false_positive','2026-11-01T09:00:00+00:00','2026-11-20T09:00:00+00:00');
  assert.deepEqual(screeningsNeedingReassessment([confirmedAfter,escalatedBefore,falsePositiveAfter],assessedAt).map(s=>s.id),['a']);
  assert.deepEqual(screeningsNeedingReassessment([escalatedBefore],null).map(s=>s.id),['b'],'with no assessment yet, any escalated review needs one');
  assert.deepEqual(screeningsNeedingReassessment([linked('d','escalated','2026-11-12T09:00:00+00:00')],assessedAt).map(s=>s.id),['d'],'falls back to the check time when no review time is stored');
});
test('the server records the screening on file instead of trusting the browser',async()=>{
  const route=await readFile(new URL('../app/api/clients/route.ts',import.meta.url),'utf8');
  assert.match(route,/payload\.screeningEvidence=screeningEvidence\(latestScreening\(screenings\)\)/);
  assert.match(route,/screenings\(id,subject_name,subject_type,case_reference,risk_state,match_count,review_status,checked_at,reviewed_at\)/);
});
