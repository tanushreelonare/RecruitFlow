import {parseFragment} from 'parse5';

export function publicJobBoard(link,source){
  try {
    const url=new URL(link,source);
    if(url.protocol!=='https:'||url.port||url.username||url.password)return null;
    const host=url.hostname;
    if(/^[a-z0-9-]{1,60}\.recruitee\.com$/i.test(host)){
      return {type:'recruitee',label:'Recruitee',host,api:'https://'+host+'/api/offers'};
    }
    const token=url.pathname.split('/').filter(Boolean)[0];
    if(!token||!/^[-a-z0-9_]{1,60}$/i.test(token))return null;
    if(host==='boards.greenhouse.io'||host==='job-boards.greenhouse.io'){
      return {type:'greenhouse',label:'Greenhouse',token,host,api:'https://boards-api.greenhouse.io/v1/boards/'+token+'/jobs?content=true'};
    }
    if(host==='jobs.lever.co'||host==='jobs.eu.lever.co'){
      const api=host==='jobs.eu.lever.co'?'api.eu.lever.co':'api.lever.co';
      return {type:'lever',label:'Lever',token,host,api:'https://'+api+'/v0/postings/'+token+'?mode=json&limit=35'};
    }
    if(host==='jobs.ashbyhq.com'){
      return {type:'ashby',label:'Ashby',host,token,api:'https://api.ashbyhq.com/posting-api/job-board/'+token};
    }
    if(host==='careers.smartrecruiters.com'||host==='jobs.smartrecruiters.com'){
      const api='https://api.smartrecruiters.com/v1/companies/'+token+'/postings';
      return {type:'smartrecruiters',label:'SmartRecruiters',host,token,api:api+'?limit=12',details:api};
    }
  }catch{}
  return null;
}
function decodeMarkup(content){
  return /^\s*&lt;/i.test(content)?
    parseFragment(content).childNodes.map(node=>node.value??'').join(''):content;
}
async function publicJson(url,signal){
  const response=await fetch(url,{signal,redirect:'error',headers:{Accept:'application/json'}});
  if(!response.ok||!response.body){await response.body?.cancel();return null;}
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let payload='',bytes=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done){payload+=decoder.decode();break;}
      bytes+=value.byteLength;
      if(bytes>4000000){await reader.cancel();return null;}
      payload+=decoder.decode(value,{stream:true});
    }
  }finally{reader.releaseLock();}
  return JSON.parse(payload);
}
function postingUrl(value,hosts,token){
  try{
    const url=new URL(value);
    const [board,posting]=url.pathname.split('/').filter(Boolean);
    if(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&hosts.includes(url.hostname)&&
      board?.toLowerCase()===token.toLowerCase()&&posting){
      url.hash='';url.search='';
      return url.href;
    }
  }catch{}
  return null;
}
export async function readPublishedJobs(board,signal){
  const data=await publicJson(board.api,signal);
  if(!data)return [];
  if(board.type==='greenhouse'){
    return (Array.isArray(data.jobs)?data.jobs:[]).slice(0,35).filter(job=>Number.isSafeInteger(job.id)&&typeof job.content==='string').map(job=>({
      url:'https://'+board.host+'/'+board.token+'/jobs/'+job.id,
      content:decodeMarkup(job.content),
    }));
  }
  if(board.type==='ashby'){
    return (Array.isArray(data.jobs)?data.jobs:[]).slice(0,35).filter(job=>job.isListed===true&&typeof job.descriptionHtml==='string')
      .map(job=>({url:postingUrl(job.jobUrl,[board.host],board.token),content:job.descriptionHtml})).filter(job=>job.url);
  }
  if(board.type==='recruitee'){
    return (Array.isArray(data.offers)?data.offers:[]).slice(0,35).filter(job=>job.status==='published')
      .map(job=>({url:postingUrl(job.careers_url,[board.host],'o'),
        content:[job.description,job.requirements].filter(part=>typeof part==='string').join('\n')}))
      .filter(job=>job.url&&job.content);
  }
  if(board.type==='smartrecruiters'){
    const postings=(Array.isArray(data.content)?data.content:[]).slice(0,12);
    const jobs=await Promise.allSettled(postings.filter(posting=>/^[a-z0-9-]{1,70}$/i.test(posting.id??'')).map(async posting=>{
      const job=await publicJson(board.details+'/'+posting.id,signal);
      const url=postingUrl(job?.applyUrl,['jobs.smartrecruiters.com','www.smartrecruiters.com','careers.smartrecruiters.com'],board.token);
      if(!url||!job.jobAd?.sections)return null;
      const content=Object.values(job.jobAd.sections).map(section=>section?.text).filter(section=>typeof section==='string').join('\n');
      return content?{url,content:decodeMarkup(content)}:null;
    }));
    return jobs.map(job=>job.value).filter(Boolean);
  }
  return (Array.isArray(data)?data:[]).slice(0,35).filter(job=>typeof job.id==='string'&&/^[\da-f-]{36}$/i.test(job.id)).map(job=>({
    url:'https://'+board.host+'/'+board.token+'/'+job.id,
    content:[job.description,job.additional].filter(part=>typeof part==='string').join('\n'),
  }));
}

