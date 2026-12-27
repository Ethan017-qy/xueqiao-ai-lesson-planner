(function(){
 'use strict';
 const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const encoder=new TextEncoder();
 function zip(files,mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document'){
  const chunks=[],central=[];let offset=0;
  function header(size){const b=new Uint8Array(size);return {b,v:new DataView(b.buffer)};}
  for(const [name,content] of files){
   const n=encoder.encode(name),data=content instanceof Uint8Array?content:encoder.encode(content);let crc=0xffffffff;
   for(const byte of data){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(crc^0xffffffff)>>>0;
   const h=header(30);h.v.setUint32(0,0x04034b50,true);h.v.setUint16(4,20,true);h.v.setUint16(6,0x800,true);h.v.setUint32(14,crc,true);h.v.setUint32(18,data.length,true);h.v.setUint32(22,data.length,true);h.v.setUint16(26,n.length,true);
   chunks.push(h.b,n,data);
   const c=header(46);c.v.setUint32(0,0x02014b50,true);c.v.setUint16(4,20,true);c.v.setUint16(6,20,true);c.v.setUint16(8,0x800,true);c.v.setUint32(16,crc,true);c.v.setUint32(20,data.length,true);c.v.setUint32(24,data.length,true);c.v.setUint16(28,n.length,true);c.v.setUint32(42,offset,true);central.push(c.b,n);offset+=30+n.length+data.length;
  }
  const end=header(22);end.v.setUint32(0,0x06054b50,true);end.v.setUint16(8,files.length,true);end.v.setUint16(10,files.length,true);end.v.setUint32(12,central.reduce((n,b)=>n+b.length,0),true);end.v.setUint32(16,offset,true);
  return new Blob([...chunks,...central,end.b],{type:mime});
 }
 function reviewLabel(r,n){const q=r.questions[n-1];if(!q)return '第'+n+'题';return ({choice:'选择题',fill:'填空题',solution:'解答题',comprehensive:'综合题',cloze:'完形填空',reading:'阅读理解',translation:'翻译',writing:'写作'}[q.type]||'题目')+'第'+r.questions.slice(0,n).filter(x=>x.type===q.type).length+'题';}
 function paperTitle(job){if(job.customName||job.spec.customName)return job.customName||job.spec.customName;if(job.spec.kind!=='questions')return job.result.title;const points=job.spec.points||[];const first=String(points[0]||job.spec.subject||'学科').split('/').pop().trim().slice(0,30);return first+(points.length>1?'等':'')+'专项练习';}
 function paragraphs(job,answers){
  const r=job.result,list=[paperTitle(job)+(answers?'（教师版）':'')];if(answers)list.push('AI生成内容，使用前请核对题目、答案及适用年级。');
  if(r.reviewPassed===false){if(answers){list.push(String(r.review||'').replace(/；?本次点数不退回[。；]?/g,''));for(const b of r.reviewIssues||[])list.push(reviewLabel(r,b.first)+'需要人工复核：',...b.issues);}}
  for(const s of r.sections)if(answers||!/例题|解析|答案|解法/.test(s.title))list.push(s.title,s.body);
  const types={choice:'选择题',fill:'填空题',solution:'解答题',comprehensive:'综合题',cloze:'完形填空',reading:'阅读理解',translation:'翻译',writing:'写作'};for(const [type,label] of Object.entries(types)){const qs=r.questions.filter(q=>q.type===type);if(!qs.length)continue;list.push(label);qs.forEach((q,i)=>{list.push((i+1)+'. '+q.stem);if(q.diagram)list.push({diagram:q.diagram});q.options.forEach((o,n)=>list.push('ABCD'[n]+'. '+o));if(answers)list.push('答案：'+q.answer,'解析：'+q.explanation);else if(['solution','comprehensive','translation','writing'].includes(q.type))list.push('\n\n');});}return list;
 }
 async function makeWord(job,answers){
  const blocks=paragraphs(job,answers),media=[],parts=[];
  for(const block of blocks){
   if(typeof block==='object'&&block.diagram){
    if(!window.XQDiagram)throw new Error('题目配图组件未加载，请刷新页面。');
    const index=media.length+1,bytes=await window.XQDiagram.png(block.diagram);media.push(bytes);
    parts.push(`<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="2560320" cy="1536192"/><wp:docPr id="${index}" name="题目配图${index}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${index}" name="图${index}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImage${index}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="2560320" cy="1536192"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
   }else for(const line of String(block).split('\n'))parts.push('<w:p><w:r><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="宋体"/><w:sz w:val="21"/></w:rPr><w:t xml:space="preserve">'+xml(line)+'</w:t></w:r></w:p>');
  }
  const body=parts.join('');
  return zip([
   ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>'],
   ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
   ['word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'+media.map((_,i)=>'<Relationship Id="rIdImage'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/diagram'+(i+1)+'.png"/>').join('')+'</Relationships>'],
   ['word/header1.xml','<?xml version="1.0" encoding="UTF-8"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:v="urn:schemas-microsoft-com:vml"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:color w:val="AAB3C1"/><w:sz w:val="18"/></w:rPr><w:t>学桥 AI 备课 · 本地版</w:t></w:r></w:p><w:p><w:r><w:pict><v:shape id="XueqiaoWatermark" type="#_x0000_t136" style="position:absolute;margin-left:0;margin-top:220pt;width:430pt;height:55pt;rotation:315;z-index:-251654144;mso-position-horizontal:center;mso-position-horizontal-relative:page;mso-position-vertical-relative:page" fillcolor="#e9edf1" stroked="f"><v:textpath style="font-family:Microsoft YaHei;font-size:18pt" string="学桥 AI 备课 · 本地版"/></v:shape></w:pict></w:r></w:p></w:hdr>'],
   ['word/document.xml','<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body+'<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>'],
   ...media.map((bytes,i)=>['word/media/diagram'+(i+1)+'.png',bytes]),
  ]);
 }
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
 async function wordPair(job){
  const student=new Uint8Array(await (await makeWord(job,false)).arrayBuffer()),teacher=new Uint8Array(await (await makeWord(job,true)).arrayBuffer());
  download(zip([['学生版.docx',student],['教师版.docx',teacher]],'application/zip'),'学桥高中备课-教师版与学生版-Word.zip');
 }
 function pdfItems(job,answers){
  const r=job.result,items=[];
  if(r.reviewPassed===false&&answers){let warning=String(r.review||'').replace(/；?本次点数不退回[。；]?/g,'')+'\n'+(r.reviewIssues||[]).map(b=>`${reviewLabel(r,b.first)}：${b.issues.join('；')}`).join('\n');items.push({text:warning,unnumbered:true,hasImage:false});}
  for(const section of r.sections)if(answers||!/例题|解析|答案|解法/.test(section.title))items.push({text:section.title+'\n'+section.body,unnumbered:true,hasImage:false});
  const types={choice:'选择题',fill:'填空题',solution:'解答题',comprehensive:'综合题',cloze:'完形填空',reading:'阅读理解',translation:'翻译',writing:'写作'};for(const [type,label] of Object.entries(types)){const qs=r.questions.filter(q=>q.type===type);if(!qs.length)continue;items.push({text:label,unnumbered:true,hasImage:false,keepWithNext:true});qs.forEach((q,i)=>{let text=(i+1)+'. '+q.stem+(q.options.length?'\n'+q.options.map((o,n)=>'ABCD'[n]+'. '+o).join('\n'):'');if(answers)text+='\n答案：'+q.answer+'\n解析：'+q.explanation;items.push({text,diagram:q.diagram||null,hasImage:false,unnumbered:true,answerSpace:!answers&&['solution','comprehensive','translation','writing'].includes(q.type)?3:!answers&&q.type==='fill'?1:0});});}return items;
 }
 async function buildPDF(job,answers){if(!window.XQWorksheetPDF)throw new Error('PDF排版组件未加载，请刷新页面。');return window.XQWorksheetPDF.build(paperTitle(job)+(answers?'（教师版）':''),pdfItems(job,answers),()=>{});}
 async function pdfPair(job){
  if(!window.XQWorksheetPDF)throw new Error('PDF排版组件未加载，请刷新页面。');
  const student=await buildPDF(job,false);
  const teacher=await buildPDF(job,true);
  download(zip([['学生版.pdf',new Uint8Array(await student.pdf.arrayBuffer())],['教师版.pdf',new Uint8Array(await teacher.pdf.arrayBuffer())]],'application/zip'),'学桥高中备课-教师版与学生版-PDF.zip');
 }
 window.XQAIMathExport={makeWord,wordPair,pdfPair,pdfItems,buildPDF,paperTitle};
})();
