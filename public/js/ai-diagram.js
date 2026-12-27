(function(){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function valid(d){return d&&d.type==='graph'&&Array.isArray(d.points)&&d.points.length>=2&&d.points.length<=8&&d.points.every((p,i)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=1000&&p.y<=1000&&(!i||p.x>d.points[i-1].x))&&d.points.at(-1).x>0&&d.points.some(p=>p.y>0);}
 function graph(d){
  if(!valid(d))return '';const maxX=Math.max(...d.points.map(p=>p.x))*1.12,maxY=Math.max(...d.points.map(p=>p.y))*1.2;
  const X=x=>65+x/maxX*380,Y=y=>240-y/maxY*185,points=d.points.map(p=>`${X(p.x).toFixed(2)},${Y(p.y).toFixed(2)}`).join(' ');
  const dots=d.points.map(p=>`<circle cx="${X(p.x).toFixed(2)}" cy="${Y(p.y).toFixed(2)}" r="3" fill="#202b3d"/><text x="${(X(p.x)+6).toFixed(2)}" y="${(Y(p.y)-7).toFixed(2)}" font-size="12">(${esc(p.x)}, ${esc(p.y)})</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300" viewBox="0 0 500 300" role="img" aria-label="${esc(d.title||'坐标折线图')}"><rect width="500" height="300" fill="white"/><g fill="#202b3d" stroke="#202b3d" font-family="Arial,sans-serif"><path d="M65 30 V240 H460" fill="none" stroke-width="1.5"/><path d="M65 30 l-4 8 M65 30 l4 8 M460 240 l-8 -4 M460 240 l-8 4" fill="none"/><polyline points="${points}" fill="none" stroke-width="2"/>${dots}</g><g fill="#202b3d" font-family="Arial,sans-serif" font-size="14"><text x="250" y="20" text-anchor="middle">${esc(String(d.title||'').slice(0,24))}</text><text x="450" y="265" text-anchor="end">${esc(String(d.xLabel||'x').slice(0,24))}</text><text x="10" y="28">${esc(String(d.yLabel||'y').slice(0,24))}</text><text x="48" y="257">0</text></g></svg>`;
 }
 function sketch(d){
  if(!Array.isArray(d.points)||!Array.isArray(d.edges)||d.points.length<2||d.points.length>20||d.edges.length>36)return '';
  const points=new Map();const X=p=>35+p.x*4.3,Y=p=>35+p.y*2.25;
  const textWidth=s=>Array.from(String(s)).reduce((n,c)=>n+(/[^\x00-\xff]/.test(c)?13:7.4),0);
  for(const p of d.points){if(!/^[A-Za-z][A-Za-z0-9]{0,5}$/.test(p.id)||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>100||p.y<0||p.y>100||points.has(p.id))return '';points.set(p.id,{...p,sx:X(p),sy:Y(p),w:p.shape==='box'?Math.max(58,textWidth(p.label||p.id)+16):0});}
  const segments=[];for(const e of d.edges){const a=points.get(e.from),b=points.get(e.to);if(!a||!b||a===b||!['solid','dashed','arrow'].includes(e.style||'solid'))return '';let x1=a.sx,y1=a.sy,x2=b.sx,y2=b.sy;const dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy);if(length<1)return '';
   // Intersect the actual rectangle boundary, rather than a fixed diagonal inset.
   const cut=p=>Math.min(Math.abs(dx)>1e-8?p.w/2/Math.abs(dx):Infinity,Math.abs(dy)>1e-8?14/Math.abs(dy):Infinity);
   if(a.shape==='box'){const t=cut(a);x1+=dx*t;y1+=dy*t;}if(b.shape==='box'){const t=cut(b);x2-=dx*t;y2-=dy*t;}
   segments.push({...e,x1,y1,x2,y2});
  }
  const used=[...points.values()].filter(p=>p.shape==='box').map(p=>({x:p.sx-p.w/2-3,y:p.sy-17,w:p.w+6,h:34}));
  const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  function cuts(s,r){for(let i=0;i<=24;i++){const t=i/24,x=s.x1+(s.x2-s.x1)*t,y=s.y1+(s.y2-s.y1)*t;if(x>r.x-2&&x<r.x+r.w+2&&y>r.y-2&&y<r.y+r.h+2)return true;}return false;}
  function place(text,x,y){const w=Math.min(210,textWidth(text)+6),h=18,candidates=[[8,-23],[-w-8,-23],[8,8],[-w-8,8],[-w/2,-28],[-w/2,13],[15,-8],[-w-15,-8]];let best=null;
   for(let i=0;i<candidates.length;i++){const [dx,dy]=candidates[i],r={x:Math.max(3,Math.min(497-w,x+dx)),y:Math.max(27,Math.min(280,y+dy)),w,h};const score=used.reduce((n,b)=>n+overlap(r,b)*30,0)+segments.reduce((n,s)=>n+(cuts(s,r)?120:0),0)+[...points.values()].reduce((n,p)=>n+(p.sx>r.x-3&&p.sx<r.x+r.w+3&&p.sy>r.y-3&&p.sy<r.y+r.h+3?300:0),0)+i;
    if(!best||score<best.score)best={r,score};}
   used.push(best.r);const r=best.r;return `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="white"/><text x="${r.x+3}" y="${r.y+13}" font-size="13" fill="#273448">${esc(text)}</text>`;
  }
  let lines='',nodes='',labels='';for(const e of segments){lines+=`<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="#273448" stroke-width="1.5" ${e.style==='dashed'?'stroke-dasharray="6 4"':''} ${e.style==='arrow'?'marker-end="url(#arrowhead)"':''}/>`;}
  for(const p of points.values()){const name=String(p.label||p.id).slice(0,24),x=p.sx,y=p.sy;if(p.shape==='box')nodes+=`<rect x="${x-p.w/2}" y="${y-14}" width="${p.w}" height="28" rx="2" fill="white" stroke="#273448"/><text x="${x}" y="${y+4}" text-anchor="middle" font-size="12" fill="#273448">${esc(name)}</text>`;else{if(p.shape!=='none')nodes+=`<circle cx="${x}" cy="${y}" r="2.2" fill="#273448"/>`;labels+=place(name,x,y);}}
  for(const e of segments)if(e.label)labels+=place(String(e.label).slice(0,24),(e.x1+e.x2)/2,(e.y1+e.y2)/2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300" viewBox="0 0 500 300" role="img" aria-label="${esc(d.title||'题目示意图')}"><rect width="500" height="300" fill="white"/><defs><marker id="arrowhead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#273448"/></marker></defs><g font-family="Arial,sans-serif">${lines}${nodes}${labels}<text x="250" y="20" text-anchor="middle" font-size="13">${esc(d.title||'')}</text></g></svg>`;
 }
 function molecule(d){
  if(!window.SmilesDrawer||!Array.isArray(d.smiles)||d.smiles.length<1||d.smiles.length>3)return '';
  const parts=[],width=Math.floor(420/d.smiles.length);
  for(let i=0;i<d.smiles.length;i++){const smiles=d.smiles[i];if(typeof smiles!=='string'||smiles.length>80||! /^[A-Za-z0-9@+\-\[\]()=#%\/\\]+$/.test(smiles))return '';let tree=null;try{window.SmilesDrawer.parse(smiles,t=>{tree=t;},()=>{});if(!tree)return '';const el=document.createElementNS('http://www.w3.org/2000/svg','svg');new window.SmilesDrawer.SvgDrawer({width:width-20,height:200,compactDrawing:true}).draw(tree,el,'light');el.setAttribute('x',String(15+i*width));el.setAttribute('y','45');el.setAttribute('width',String(width-20));el.setAttribute('height','200');parts.push(el.outerHTML);}catch{return '';}
   if(i<d.smiles.length-1){const x=15+(i+1)*width-18;parts.push(`<path d="M${x-10} 145 h24 m-5 -5 l5 5 -5 5" fill="none" stroke="#273448" stroke-width="1.5"/><text x="${x+2}" y="135" text-anchor="middle" font-size="11">${esc(String(d.arrows?.[i]||'').slice(0,24))}</text>`);}
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300" viewBox="0 0 500 300" role="img" aria-label="${esc(d.title||'化学结构示意图')}"><rect width="500" height="300" fill="white"/><text x="250" y="22" text-anchor="middle" font-size="14" font-family="Arial,sans-serif">${esc(d.title||'')}</text>${parts.join('')}</svg>`;
 }
 function reaction(d){
  if(!Array.isArray(d.steps)||d.steps.length<2||d.steps.length>6)return '';
  const parts=[];for(let i=0;i<d.steps.length;i++){
   const step=d.steps[i],col=i%3,row=Math.floor(i/3),x=15+col*162,y=32+row*133;
   if(!step||(!step.label&&!step.smiles))return '';
   if(step.smiles){if(!window.SmilesDrawer||typeof step.smiles!=='string'||step.smiles.length>80||! /^[A-Za-z0-9@+\-\[\]()=#%\/\\]+$/.test(step.smiles))return '';let tree=null;try{window.SmilesDrawer.parse(step.smiles,t=>{tree=t;},()=>{});if(!tree)return '';const el=document.createElementNS('http://www.w3.org/2000/svg','svg');new window.SmilesDrawer.SvgDrawer({width:115,height:80,compactDrawing:true}).draw(tree,el,'light');el.setAttribute('x',x);el.setAttribute('y',y);el.setAttribute('width','115');el.setAttribute('height','80');parts.push(el.outerHTML);}catch{return '';}}
   else parts.push(`<rect x="${x+17}" y="${y+23}" width="82" height="34" fill="white" stroke="#273448"/><text x="${x+58}" y="${y+45}" text-anchor="middle" font-size="13">${esc(String(step.label).slice(0,12))}</text>`);
   if(step.smiles&&step.label)parts.push(`<text x="${x+58}" y="${y+94}" text-anchor="middle" font-size="12">${esc(String(step.label).slice(0,12))}</text>`);
   if(i<d.steps.length-1){const label=esc(String(d.arrows?.[i]||'').slice(0,12));if(col<2)parts.push(`<path d="M${x+119} ${y+40} h33 m-5 -4 l5 4 -5 4" fill="none" stroke="#273448"/><text x="${x+135}" y="${y+30}" text-anchor="middle" font-size="10">${label}</text>`);else parts.push(`<path d="M${x+55} ${y+99} v17 H72 v13" fill="none" stroke="#273448"/><path d="M68 ${y+125} l4 4 4 -4" fill="none" stroke="#273448"/><text x="250" y="${y+112}" text-anchor="middle" font-size="10">${label}</text>`);}
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300" viewBox="0 0 500 300" role="img" aria-label="${esc(d.title||'反应流程图')}"><rect width="500" height="300" fill="white"/><g font-family="Arial,sans-serif" fill="#273448">${parts.join('')}</g></svg>`;
 }
 function svg(d){if(!d)return '';if(d.type==='graph')return graph(d);if(d.type==='sketch')return sketch(d);if(d.type==='molecule')return molecule(d);if(d.type==='reaction')return reaction(d);return '';}
 async function load(d){const text=svg(d);if(!text)throw new Error('题目配图数据无效');const url=URL.createObjectURL(new Blob([text],{type:'image/svg+xml'}));try{const img=new Image();img.src=url;await img.decode();return img;}finally{URL.revokeObjectURL(url);}}
 async function png(d){const img=await load(d),canvas=document.createElement('canvas');canvas.width=1000;canvas.height=600;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1000,600);ctx.drawImage(img,0,0,1000,600);const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('题目配图生成失败')),'image/png'));return new Uint8Array(await blob.arrayBuffer());}
 window.XQDiagram={svg,load,png};
})();
