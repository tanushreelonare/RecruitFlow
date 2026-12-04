const nameKey = name => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  .replace(/(?:\s+(?:private|pvt|limited|ltd|inc|llc|plc|corp|corporation))+$/,'');
const baseName = company => company.name.split(/\s+\(/)[0];
const externalSources = {
  'freecharge.in':[
    ['comeasyouare@freecharge.com','https://www.linkedin.com/company/freecharge-in/','Freecharge’s company post listed this inbox for its diversity hiring initiative.'],
    ['recruiting@freecharge.com','https://www.linkedin.com/posts/raghav-garg16_hrsystems-hrtech-aiinhr-activity-7328626529012277248-qXLt','Published in an earlier Freecharge HR systems hiring post.'],
    ['ambika.shekhawat@freecharge.com','https://www.linkedin.com/posts/ambikashekhawat_hiring-learninganddevelopment-freechargecareers-activity-7358182722906808320-m78H','Published in an earlier Freecharge learning and development hiring post.','Ambika Shekhawat'],
  ],
  'cginfinity.com':[
    ['recruitments.india@cginfinity.com','https://www.linkedin.com/posts/cginfinity_wearehiring-noidajobs-techcareers-activity-7382083957040820224-cUcb','CG Infinity published this inbox in an earlier hiring post for its Noida team.'],
  ],
  'vetic.in':[
    ['anshika.maurya@vetic.in','https://in.linkedin.com/in/anshikamauryacabincrewhrprofessional','Published by the contact in Vetic hiring posts.','Anshika Maurya'],
  ],
  'digitide.com':[
    ['samadhan.ghadge@digitide.com','https://in.linkedin.com/in/samadhan-ghadge-33507a140','Published by the contact in a Digitide hiring post for Hyderabad.','Samadhan Ghadge'],
  ],
};

export function publishedRecruitingContacts(company){
  if(!company.source)return [];
  const host=new URL(company.source).hostname.replace(/^www\./,'');
  return (externalSources[host]??[]).map(([email,source,note,name])=>({
    email,source,note,name,kind:name?'Recruiting contact':'Shared recruiting inbox',
    sourceLabel:'Public LinkedIn hiring post',
  }));
}

export function publicUrl(value){
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port?url:null;
  }catch{return null;}
}

const feeds=[
  {name:'Jobicy',url:'https://jobicy.com/api/jobs?count=100',ttl:3600000,host:'jobicy.com',
    parse:job=>[job.companyName,job.jobTitle,job.url,job.jobDescription]},
  {name:'Remotive',url:'https://remotive.com/api/remote-jobs',ttl:21600000,host:'remotive.com',
    parse:job=>[job.company_name,job.title,job.url,job.description]},
];
const snapshots=new Map();

async function readFeed(feed,signal){
  const previous=snapshots.get(feed.name);
  if(previous&&Date.now()<previous.expires)return previous.jobs;
  const response=await fetch(feed.url,{signal,redirect:'error',headers:{Accept:'application/json'}});
  if(!response.ok||!response.body){await response.body?.cancel();throw new Error('Job feed unavailable');}
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let text='',bytes=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done){text+=decoder.decode();break;}
      bytes+=value.byteLength;
      if(bytes>8000000){await reader.cancel();throw new Error('Job feed exceeded the size limit');}
      text+=decoder.decode(value,{stream:true});
    }
  }finally{reader.releaseLock();}
  const data=JSON.parse(text);
  if(!Array.isArray(data.jobs))throw new Error('Job feed unavailable');
  const jobs=data.jobs.slice(0,1600).map(feed.parse).flatMap(([employer,title,value,content])=>{
    const url=publicUrl(value);
    if(typeof employer!=='string'||typeof title!=='string'||!url||
      url.hostname.replace(/^www\./,'')!==feed.host||!/^\/(?:remote-jobs|jobs)\//i.test(url.pathname))return [];
    url.search='';url.hash='';
    return [{employer,title:title.slice(0,160),url:url.href,content:typeof content==='string'?content.slice(0,60000):'',platform:feed.name}];
  });
  snapshots.set(feed.name,{jobs,expires:Date.now()+feed.ttl});
  return jobs;
}

export async function searchJobFeeds(company,signal){
  const companyName=nameKey(baseName(company));
  const responses=await Promise.allSettled(feeds.map(feed=>readFeed(feed,signal)));
  return {
    checked:feeds.filter((_,index)=>responses[index].status==='fulfilled').map(feed=>feed.name),
    jobs:responses.flatMap(result=>result.value??[]).filter(job=>nameKey(job.employer)===companyName).slice(0,12),
  };
}

export async function searchLangSearch(query,key,signal){
  const response=await fetch('https://api.langsearch.com/v1/web-search',{
    method:'POST',signal,redirect:'error',
    headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+key},
    body:JSON.stringify(query),
  });
  if(!response.ok)throw new Error('Web index unavailable');
  const payload=await response.json();
  const pages=payload.data?.webPages?.value;
  if(!Array.isArray(pages))throw new Error('Web index returned an invalid response');
  return pages;
}

export async function searchPublicWeb(company,role,key,signal){
  if(!key)return {status:'unconfigured',leads:[]};
  const name=baseName(company).replace(/["\\]/g,'');
  const area=role?.replace(/["\\]/g,'')??'';
  const queries=[
    {query:'"'+name+'" '+area+' recruiting careers hiring recruiter contact',count:8},
    {query:'"'+name+'" '+area+' hiring recruiting jobs application contacts',count:8,
      includeDomains:['linkedin.com','instagram.com']},
  ];
  const results=await Promise.allSettled(queries.map(query=>searchLangSearch(query,key,signal)));
  const companyKey=nameKey(name);
  const unique=new Map();
  for(const result of results.flatMap(item=>item.value??[])){
    const url=publicUrl(result.url);
    if(!url||typeof result.name!=='string')continue;
    const visible=nameKey(result.name+' '+(result.snippet??''));
    if(!companyKey||!(' '+visible+' ').includes(' '+companyKey+' '))continue;
    url.search='';url.hash='';
    const source=/(?:^|\.)linkedin\.com$/i.test(url.hostname)?'LinkedIn':
      /(?:^|\.)instagram\.com$/i.test(url.hostname)?'Instagram':url.hostname.replace(/^www\./,'');
    unique.set(url.href,{url:url.href,title:result.name.replace(/<[^>]*>/g,'').slice(0,170),platform:source});
  }
  const successful=results.filter(result=>result.status==='fulfilled').length;
  return {status:successful===queries.length?'searched':successful?'partial':'unavailable',leads:[...unique.values()].slice(0,12)};
}
