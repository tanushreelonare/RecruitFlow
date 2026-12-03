import {parseFragment} from 'parse5';

export function publicJobBoard(link,source){
  try {
    const url=new URL(link,source);
    if(url.protocol!=='https:'||url.port||url.username||url.password)return null;
    const token=url.pathname.split('/').filter(Boolean)[0];
    if(!token||!/^[-a-z0-9_]{1,60}$/i.test(token))return null;
    const host=url.hostname;
    if(host==='boards.greenhouse.io'||host==='job-boards.greenhouse.io'){
      return {type:'greenhouse',token,host,api:'https://boards-api.greenhouse.io/v1/boards/'+token+'/jobs?content=true'};
    }
    if(host==='jobs.lever.co'||host==='jobs.eu.lever.co'){
      const api=host==='jobs.eu.lever.co'?'api.eu.lever.co':'api.lever.co';
      return {type:'lever',token,host,api:'https://'+api+'/v0/postings/'+token+'?mode=json&limit=35'};
    }
  }catch{}
  return null;
}
function decodeMarkup(content){
  return /^\s*&lt;/i.test(content)?
    parseFragment(content).childNodes.map(node=>node.value??'').join(''):content;
}
export async function readPublishedJobs(board,signal){
  const response=await fetch(board.api,{signal,redirect:'error',headers:{Accept:'application/json'}});
  if(!response.ok||!response.body){await response.body?.cancel();return [];}
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let payload='',bytes=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done){payload+=decoder.decode();break;}
      bytes+=value.byteLength;
      if(bytes>4000000){await reader.cancel();return [];}
      payload+=decoder.decode(value,{stream:true});
    }
  }finally{reader.releaseLock();}
  const data=JSON.parse(payload);
  if(board.type==='greenhouse'){
    return (Array.isArray(data.jobs)?data.jobs:[]).slice(0,35).filter(job=>Number.isSafeInteger(job.id)&&typeof job.content==='string').map(job=>({
      url:'https://'+board.host+'/'+board.token+'/jobs/'+job.id,
      content:decodeMarkup(job.content),
    }));
  }
  return (Array.isArray(data)?data:[]).slice(0,35).filter(job=>typeof job.id==='string'&&/^[\da-f-]{36}$/i.test(job.id)).map(job=>({
    url:'https://'+board.host+'/'+board.token+'/'+job.id,
    content:[job.description,job.additional].filter(part=>typeof part==='string').join('\n'),
  }));
}

