'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const AI=require('../lib/ai-math'),{createApp,validateConfig}=require('../server');
const request={subject:'数学',grade:'高一',mode:'topic',model:'configured',kind:'questions',difficulty:'基础',points:['集合'],counts:{fill:1}};
const draft={title:'集合练习',sections:[],questions:[{type:'fill',stem:'集合 A={1,2}，求 A 的元素个数。',options:[],answer:'2',explanation:'集合包含两个不同元素，故元素个数为2。'}]};
const response=value=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}],usage:{prompt_tokens:100,completion_tokens:100}}));
test('validate specification and reject unexpected values',()=>{
 assert.equal(AI.specification(request).count,1);
 assert.throws(()=>AI.specification({...request,points:['unknown']}));
 assert.throws(()=>AI.specification({...request,counts:{fill:26}}));
 assert.throws(()=>AI.specification({...request,notes:'x'.repeat(1201)}));
 assert.throws(()=>AI.specification({...request,subject:'物理',counts:{reading:1}}));
 assert.equal(AI.numericExpression('2+3*4'),14);
 assert.equal(AI.numericExpression('process.exit()'),null);
});
test('generate with simulated drafting and review; key sent only to configured provider',async()=>{
 process.env.API_KEY='test-only-not-a-real-key';process.env.API_MODEL='mock-model';
 const calls=[];const result=await AI.generate(AI.specification(request),async(url,init)=>{
  const body=JSON.parse(init.body);calls.push(body);assert.equal(body.model,'mock-model');assert.equal(init.headers.Authorization,'Bearer test-only-not-a-real-key');
  return response(body.messages[0].content.includes('你是独立的')?{valid:true,issues:[]}:draft);
 });
 assert.equal(result.questions.length,1);assert.equal(result.reviewPassed,true);assert.equal(calls.length,2);
 assert.equal(JSON.stringify(result).includes(process.env.API_KEY),false);
});
test('unavailable reviewer leaves explicit unreviewed result',async()=>{
 const result=await AI.generate(AI.specification(request),async(url,init)=>JSON.parse(init.body).messages[0].content.includes('你是独立的')?new Response('',{status:503}):response(draft));
 assert.equal(result.reviewPassed,false);assert.match(result.reviewIssues[0].issues.join(''),/复核/);
});
test('partial generation preserves completed batch',async()=>{
 const spec=AI.specification({...request,counts:{fill:1,solution:1}});
 const result=await AI.generate(spec,async(url,init)=>{const body=JSON.parse(init.body),prompt=body.messages[0].content;if(prompt.includes('你是独立的'))return response({valid:true,issues:[]});return prompt.includes('"solution":1')?new Response('',{status:401}):response(draft);});
 assert.equal(result.partial,true);assert.equal(result.questions.length,1);assert.equal(result.reviewPassed,false);
});
test('provider errors and length truncation never expose response body',async()=>{
 await assert.rejects(()=>AI.completion([],100,async()=>new Response('secret upstream error',{status:401}),'configured'),/HTTP 401/);
 await assert.rejects(()=>AI.completion([],100,async()=>new Response(JSON.stringify({choices:[{finish_reason:'length'}]})),'configured'),/截断/);
});
test('configuration rejects insecure remote endpoints',()=>{
 const saved=process.env.API_BASE_URL;
 try{for(const u of ['http://example.com/v1','https://user:pass@example.com','https://example.com/?key=secret']){process.env.API_BASE_URL=u;assert.throws(validateConfig);}process.env.API_BASE_URL='http://127.0.0.1:8000/v1';validateConfig();}finally{if(saved===undefined)delete process.env.API_BASE_URL;else process.env.API_BASE_URL=saved;}
});
test('local HTTP app: no login, no secrets, origin/host enforcement, async job lifecycle',async()=>{
 let finish;const app=createApp({generate:()=>new Promise(resolve=>finish=resolve)});await new Promise(r=>app.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${app.address().port}`;
 try{
  const config=await (await fetch(base+'/api/config')).text();assert(!config.includes(process.env.API_KEY));
  assert.equal((await fetch(base)).status,200);
  assert.equal((await fetch(base+'/.env')).status,404);
  const badHostStatus=await new Promise((resolve,reject)=>{require('node:http').get(base+'/api/config',{headers:{Host:'evil.example'}},r=>{r.resume();resolve(r.statusCode);}).on('error',reject);});assert.equal(badHostStatus,403);
  const post=origin=>fetch(base+'/api/generate',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(request)});
  assert.equal((await post('https://evil.example')).status,403);
  const r=await post(base);assert.equal(r.status,202);const {id}=await r.json();
  assert.equal((await post(base)).status,409);
  assert.equal((await (await fetch(base+'/api/jobs/'+id)).json()).status,'running');
  finish(draft);await new Promise(r=>setImmediate(r));
  assert.equal((await (await fetch(base+'/api/jobs/'+id)).json()).status,'done');
 }finally{await new Promise(r=>app.close(r));}
});
test('Word exports are real DOCX archives and student version excludes answers',async()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 const context={window:{},TextEncoder,Blob,Uint8Array,DataView};vm.createContext(context);
 vm.runInContext(fs.readFileSync(require.resolve('../public/js/ai-math-export.js'),'utf8'),context);
 const job={spec:{kind:'questions',points:['集合']},result:{...draft,questions:[{...draft.questions[0],answer:'TEACHER_ANSWER_ONLY',explanation:'TEACHER_EXPLANATION_ONLY'}]}};
 for(const teacher of [false,true]){
  const buffer=Buffer.from(await (await context.window.XQAIMathExport.makeWord(job,teacher)).arrayBuffer());
  assert.equal(buffer.readUInt32LE(),0x04034b50);assert(buffer.includes(Buffer.from('word/document.xml')));
  assert.equal(buffer.includes(Buffer.from('TEACHER_ANSWER_ONLY')),teacher);
  assert.equal(buffer.includes(Buffer.from('TEACHER_EXPLANATION_ONLY')),teacher);
 }
});
test('output allowance bounds requests and diagrams are normalized',async()=>{
 process.env.MAX_OUTPUT_TOKENS='1000';let requested=0;
 try{const result=await AI.generate(AI.specification(request),async(url,init)=>{requested+=JSON.parse(init.body).max_tokens;return response(draft);});assert.equal(result.reviewPassed,false);assert(requested<=1000);}finally{delete process.env.MAX_OUTPUT_TOKENS;}
 assert.equal(AI.normalizeDiagram({type:'graph',points:[{x:1,y:2},{x:0,y:3}]}),null);
 assert.equal(AI.normalizeDiagram({type:'molecule',smiles:['CCO']}).type,'molecule');
 assert(AI.specification({...request,subject:'英语',points:[Object.values(AI.catalog['英语'])[0][0]],counts:{reading:1}}));
});
