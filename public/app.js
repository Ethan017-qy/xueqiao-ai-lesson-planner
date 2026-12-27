'use strict';
const $=id=>document.getElementById(id);let config,job;const points=new Set();
const text=(tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value;if(cls)e.className=cls;return e;};
async function api(url,options){const r=await fetch(url,options);const data=await r.json();if(!r.ok)throw Error(data.error||'请求失败');return data;}
function topics(){
 $('topics').replaceChildren();const query=$('search').value.trim();
 for(const [group,items] of Object.entries(config.catalog[$('subject').value])){
  const shown=items.filter(p=>!query||p.includes(query)||group.includes(query));if(!shown.length)continue;
  const details=document.createElement('details');details.open=!!query||points.size>0;
  details.append(text('summary',group));
  for(const point of shown){const label=document.createElement('label');label.className='topic';const input=document.createElement('input');input.type='checkbox';input.checked=points.has(point);input.addEventListener('change',()=>{if(input.checked&&points.size>=10){input.checked=false;return;}input.checked?points.add(point):points.delete(point);$('selected').textContent=`已选 ${points.size} / 10`;});label.append(input,document.createTextNode(point));details.append(label);}
  $('topics').append(details);
 }
}
function counts(){
 $('counts').replaceChildren();for(const [key,label] of Object.entries(config.types)){
  if($('subject').value!=='英语'&&['cloze','reading','translation','writing'].includes(key))continue;
  const wrap=text('label',label),input=document.createElement('input');input.type='number';input.min=0;input.max=['solution','comprehensive'].includes(key)?5:25;input.value=key==='choice'?2:key==='fill'?1:0;input.name=key;wrap.append(input);$('counts').append(wrap);
 }
}
function render(){
 const r=job.result,teacher=$('edition').value==='teacher',preview=$('preview');preview.replaceChildren();preview.append(text('h2',window.XQAIMathExport.paperTitle(job)+(teacher?'（教师版）':'（学生版）')));
 if(teacher){preview.append(text('p',r.review||'使用前请人工复核。'));for(const issue of r.reviewIssues||[])preview.append(text('p',`第 ${issue.first} 题：${issue.issues.join('；')}`));}
 for(const section of r.sections||[]){if(!teacher&&/例题|解析|答案|解法/.test(section.title))continue;preview.append(text('h3',section.title),text('p',section.body));}
 r.questions.forEach((q,i)=>{const block=document.createElement('section');block.className='question';block.append(text('h3',`${i+1}. ${config.types[q.type]||'题目'}`),text('p',q.stem));
  if(q.diagram){const image=document.createElement('div');block.append(image);try{window.XQDiagram.load(q.diagram).then(img=>image.append(img)).catch(()=>{image.textContent='配图无法显示，请人工检查';});}catch{image.textContent='请在导出文件中查看配图';}}
  (q.options||[]).forEach((o,n)=>block.append(text('p','ABCD'[n]+'. '+o)));
  if(teacher)block.append(text('p','答案：'+q.answer),text('p','解析：'+q.explanation));preview.append(block);
 });for(const id of ['pdf','word','save'])$(id).disabled=false;
}
$('search').addEventListener('input',topics);
$('subject').addEventListener('change',()=>{points.clear();$('selected').textContent='已选 0 / 10';topics();counts();});
$('edition').addEventListener('change',()=>{if(job)render();});
$('generate').addEventListener('submit',async e=>{
 e.preventDefault();const countValues=Object.fromEntries([...$('counts').querySelectorAll('input')].map(el=>[el.name,Number(el.value)]));
 if(!points.size){$('status').textContent='请先选择知识点。';return;}
 const spec={subject:$('subject').value,grade:$('grade').value,kind:$('kind').value,difficulty:$('difficulty').value,points:[...points],counts:countValues,notes:$('notes').value,customName:$('title').value,minutes:$('minutes').value?Number($('minutes').value):null};
 $('submit').disabled=true;$('status').textContent='正在生成并逐题复核，通常需要 1–4 分钟，请保持页面打开…';
 try{const {id}=await api('/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(spec)});
  let current;do{await new Promise(r=>setTimeout(r,1400));current=await api('/api/jobs/'+id);}while(current.status==='running');
  if(current.status==='failed')throw Error(current.error);
  job=current;render();$('status').textContent=current.result.review;
 }catch(error){$('status').textContent=error.message;}finally{$('submit').disabled=false;}
});
for(const [id,fn] of [['pdf','pdfPair'],['word','wordPair']])$(id).addEventListener('click',async()=>{if(!job)return;$(id).disabled=true;try{await window.XQAIMathExport[fn](job);}catch{$('status').textContent='导出失败，请尝试另一种格式或保存 JSON。';}finally{$(id).disabled=false;}});
$('save').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(job,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='学桥备课.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);});
$('import').addEventListener('change',async()=>{
 try{const file=$('import').files[0];if(!file)return;if(file.size>200000)throw Error();const value=JSON.parse(await file.text());
  // Only allow text and normalized known diagrams from local exports.
  const r=value.result;if(!r||!Array.isArray(r.questions)||r.questions.length<1||r.questions.length>25)throw Error();
  const cleanString=(v,max=8000)=>{if(typeof v!=='string'||v.length>max)throw Error();return v;};
  const questions=r.questions.map(q=>{if(!Object.hasOwn(config.types,q.type)||!Array.isArray(q.options)||q.options.length>4)throw Error();return {type:q.type,stem:cleanString(q.stem),answer:cleanString(q.answer),explanation:cleanString(q.explanation),options:q.options.map(v=>cleanString(v)),...(q.diagram?{diagram:null}:{})};});
  // Imported diagrams are deliberately excluded; rendering arbitrary diagram JSON is unsafe.
  if(!Array.isArray(r.sections)||r.sections.length>8)throw Error();
  job={spec:{kind:'questions',subject:'',points:[],customName:cleanString(value.spec?.customName||'',80)},result:{title:cleanString(r.title,100),sections:r.sections.map(s=>({title:cleanString(s.title,100),body:cleanString(s.body)})),questions,reviewPassed:false,review:'已打开本地文件，请重新人工核对。导入时不恢复配图。',reviewIssues:[]}};
  render();$('status').textContent=job.result.review;
 }catch{$('status').textContent='无法打开此 JSON，请选择本应用保存的备课文件（不超过 200 KB）。';}finally{$('import').value='';}
});
(async()=>{try{config=await api('/api/config');for(const s of config.subjects)$('subject').append(new Option(s,s));for(const g of config.grades)$('grade').append(new Option(g,g));topics();counts();$('connection').textContent=config.configured?'已配置 · '+config.model:'尚未配置 API · 请编辑 .env 并重启';$('submit').disabled=!config.configured;}catch{$('status').textContent='本地服务连接失败，请重新启动。';}})();
