'use strict';
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const AI=require('./lib/ai-math');
const ROOT=path.join(__dirname,'public');
function createApp({generate=AI.generate}={}) {
 const jobs=new Map();let busy=false;
 const server=http.createServer(async(req,res)=>{
  const origin=`http://127.0.0.1:${server.address().port}`;
  const json=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  if(req.headers.host!==new URL(origin).host)return json(403,{error:'请使用终端显示的 127.0.0.1 地址访问'});
  try {
   const url=new URL(req.url,origin);
   if(req.method==='GET'&&url.pathname==='/api/config')return json(200,{configured:Boolean(process.env.API_KEY),model:process.env.API_MODEL||'deepseek-chat',subjects:AI.subjects,catalog:AI.catalog,types:AI.TYPES,grades:AI.GRADES});
   if(req.method==='GET'&&url.pathname.startsWith('/api/jobs/')){
    const job=jobs.get(url.pathname.split('/').pop());return json(job?200:404,job||{error:'任务已失效，请重新生成'});
   }
   if(req.method==='POST'&&url.pathname==='/api/generate'){
    if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return json(403,{error:'请求来源无效'});
    if(busy)return json(409,{error:'已有任务正在生成，请等待完成'});
    if(!process.env.API_KEY)return json(400,{error:'请先在 .env 中配置 API_KEY 并重启应用'});
    let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>16000)return json(413,{error:'请求过大'});}
    let spec;try{spec=AI.specification({...JSON.parse(raw),model:'configured',mode:'topic'});}catch(e){return json(400,{error:e instanceof SyntaxError?'请求格式无效':e.message});}
    const id=crypto.randomUUID(),job={id,status:'running',spec};jobs.set(id,job);busy=true;
    if(jobs.size>20)jobs.delete(jobs.keys().next().value);
    json(202,{id});
    Promise.resolve().then(()=>generate(spec)).then(result=>{job.status='done';job.result=result;},error=>{job.status='failed';job.error=AI.safeError(error);}).finally(()=>{busy=false;});return;
   }
   if(url.pathname.startsWith('/api/'))return json(404,{error:'接口不存在'});
   if(req.method!=='GET')return json(405,{error:'方法不支持'});
   const relative=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).slice(1);
   const file=path.resolve(ROOT,relative);
   if(!file.startsWith(ROOT+path.sep))return json(403,{error:'路径无效'});
   const body=await fs.readFile(file),ext=path.extname(file);
   const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.md':'text/plain; charset=utf-8'}[ext];
   if(!type)return json(404,{error:'文件不存在'});
   res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body);
  }catch(error){json(error.code==='ENOENT'?404:500,{error:'请求无法处理'});}
 });return server;
}
function validateConfig(){
 if(process.env.API_BASE_URL){const u=new URL(process.env.API_BASE_URL);if(u.username||u.password||u.search||u.hash)throw Error('API_BASE_URL 不能包含凭据、参数或片段');if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)))throw Error('远程模型地址必须使用 HTTPS');}
 if(process.env.MAX_OUTPUT_TOKENS&&(!/^\d+$/.test(process.env.MAX_OUTPUT_TOKENS)||Number(process.env.MAX_OUTPUT_TOKENS)<1000||Number(process.env.MAX_OUTPUT_TOKENS)>500000))throw Error('MAX_OUTPUT_TOKENS 须为 1000 至 500000 的整数');
}
if(require.main===module){
 try{validateConfig();const port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT 无效');const app=createApp();app.on('error',()=>{console.error('启动失败：请检查端口是否被占用。');process.exitCode=1;});app.listen(port,'127.0.0.1',()=>console.log(`学桥 AI 备课本地版：http://127.0.0.1:${port}\n按 Ctrl+C 退出；API Key 仅由本机服务读取。`));}catch{console.error('配置无效，请检查 .env 和 README。');process.exitCode=1;}
}
module.exports={createApp,validateConfig};
