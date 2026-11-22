import test from 'node:test';
import assert from 'node:assert/strict';
import {displayScreeningMatch,publisherText} from '../app/lib/display-screening-match.js';

test('legacy publisher markup becomes readable without changing stored source evidence or scores',()=>{
  const original={name:'First Person<br>Second Person',source:'MT',sourceClass:'mt',type:'Court-order subject',confidence:0,detail:'Variation &amp; cancellation',meta:['123M<br/>456M'],href:'https://example.org/evidence.pdf',identificationNumbers:['123M<br />456M']};
  const shown=displayScreeningMatch(original);
  assert.equal(shown.name,'First Person; Second Person');
  assert.deepEqual(shown.identificationNumbers,['123M; 456M']);
  assert.equal(shown.detail,'Variation & cancellation');
  assert.equal(shown.confidence,0);
  assert.equal(shown.href,original.href);
  assert.equal(original.name,'First Person<br>Second Person');
  assert.deepEqual(original.meta,['123M<br/>456M']);
});
test('plain source text remains plain and formatting is never injected as HTML',()=>{
  assert.equal(publisherText('Alina JUC'),'Alina JUC');
  assert.equal(publisherText('<strong>Company</strong>&nbsp; &quot;A&quot;'),'Company "A"');
  assert.equal(publisherText(null),'');
});
