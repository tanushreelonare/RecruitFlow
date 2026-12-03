import {companies,roles} from '../dist/catalog.js';
import {readContacts,scoreContact} from './contacts.js';
import {publicJobBoard,readPublishedJobs} from './public-jobs.js';

const aliases = {
  'Arvato Systems': ['arvato-systems.de'],
  'Konecranes': ['konecranes.com'],
};
const recruitingPages = {
  'Konecranes': [
    'https://konecranes.careers/job/ai-adoption-lead-in-espoo-finland-jid-3508',
    'https://konecranes.careers/job/trainee-global-it-technical-support-in-pune-india-jid-2280',
    'https://konecranes.careers/job/global-process-analyst-finance-in-hyvinkaeae-finland-jid-3411',
    'https://konecranes.careers/job/system-development-specialist-in-haemeenlinna-finland-jid-3571',
    'https://konecranes.careers/job/chief-project-engineer-mechanics-in-hyvinkaeae-finland-jid-3577',
  ],
};
const priority = /career|jobs?|vacanc|recruit|talent|staff|team|people|leadership|management|executives|join-us|work-with|position|karriere|bewerbung|(?:^|\/)about|contact/i;
const contactPriority = /recruit|talent|people|team|karriere|staff/i;
const editorial = /(?:^|[/.])(?:blog|insights|newsroom|news|articles|engineering|authors?|contributors?|bios?|profiles?|employees?|directory|personnel)(?:[./_-]|$)/i;
const employeeSources = /(?:people|staff|employee|directory|authors?|contributors?|bios?|profiles?|team|our-people)/i;
const ignored = /(?:privacy|data-protection|legal|faq|[#?]apply|imprint|cookie|login|signup|polic|logout|unsubscribe|image|assets|cdn-cgi)/i;
const UA = 'RoleAtlas/1.0 (+public company contact discovery)';
const LIMIT = 24;
const MAX_HTML_BYTES = 4 * 1024 * 1024;
const hostOf = url=>new URL(url).hostname.replace(/^www\./,'');
const publicSectionHost=/^(?:careers?|jobs?|talent|workat|blog|newsroom|engineering)\./i;
function candidate(value, base, allowed) {
  try {
    const url=new URL(value,base);
    const host=hostOf(url.href);
    const permitted=allowed.includes(host)||publicSectionHost.test(host)&&allowed.some(root=>host.endsWith('.'+root));
    if(url.protocol!=='https:'||url.username||url.password||url.port||!permitted)return null;
    url.hash='';
    for(const key of [...url.searchParams.keys()])if(/^utm_|^source$|^ref$/i.test(key))url.searchParams.delete(key);
    return url.href;
  } catch {return null;}
}
function robotRules(text) {
  const groups=[];
  let list=null,readingRules=false;
  const sitemaps=[];
  for(const line of text.split(/\r?\n/)){
    const [,key,value]=line.split('#')[0].match(/^\s*([^:]+):\s*(.+?)\s*$/)||[];
    switch(key?.trim().toLowerCase()){
      case 'user-agent':
        if(!list||readingRules){list={agents:[],rules:[]};groups.push(list);readingRules=false;}
        list.agents.push(value.toLowerCase());break;
      case 'allow':case 'disallow':
        if(list){
          readingRules=true;
          if(value.startsWith('/'))list.rules.push({path:value,allow:key.trim().toLowerCase()==='allow'});
        }
        break;
      case 'sitemap':sitemaps.push(value);
    }
  }
  const specific=groups.filter(g=>g.agents.some(a=>a!=='*'&&'roleatlas'.startsWith(a)));
  const rules=(specific.length?specific:groups.filter(g=>g.agents.includes('*'))).flatMap(g=>g.rules);
  const regex=path=>new RegExp('^'+path.split('*').map(part=>part.replace(/[|\\{}()[\]^$+?.]/g,'\\$&')).join('.*').replace(/\\\$$/,'$'));
  return {sitemaps,allows:url=>{
    const u=new URL(url);
    const matching=rules.filter(r=>regex(r.path).test(u.pathname+u.search)).sort((a,b)=>b.path.length-a.path.length||Number(b.allow)-Number(a.allow));
    return matching[0]?.allow??true;
  }};
}
async function fetchText(url,{signal,accept='text/html',allowRedirect,maxBytes=1000000,headOnly=false}){
  try {
    const response=await fetch(url,{signal,redirect:'manual',headers:{Accept:accept,'User-Agent':UA}});
    if(allowRedirect&&[301,302,303,307,308].includes(response.status)){
      const location=response.headers.get('location');
      await response.body?.cancel();
      return {redirect:location};
    }
    if(!response.ok){await response.body?.cancel();return {status:response.status};}
    if(accept==='text/html'&&!/text\/html|application\/xhtml/i.test(response.headers.get('content-type')??'')){
      await response.body?.cancel();return {};
    }
    const reader=response.body?.getReader();
    if(!reader)return {};
    const decoder=new TextDecoder();
    let bytes=0,text='';
    try{
      for(;;){
        const {value,done}=await reader.read();
        if(done)return {text:text+decoder.decode()};
        bytes+=value.length;
        text+=decoder.decode(value,{stream:true});
        if(headOnly){
          const end=text.toLowerCase().indexOf('</head>');
          if(end>=0&&end<maxBytes){await reader.cancel();return {text:text.slice(0,end+7)};}
        }
        if(bytes>maxBytes){
          await reader.cancel();
          return headOnly?{text:text.slice(0,maxBytes)}:{tooLarge:true};
        }
      }
    }finally{reader.releaseLock();}
  }catch{return {unreachable:true};}
}
function sitemapUrls(text=''){
  return [...text.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map(m=>m[1].replaceAll('&amp;','&'));
}
async function webIndex(company,role,key,signal,allDepartments){
  const title=roles[role]?.[0]??'human resources';
  const host=hostOf(company.source);
  const queries=allDepartments?[
    'site:'+host+' (staff OR directory OR employees OR team) email',
    'site:'+host+' (author OR bio OR blog OR engineering) email',
    'site:'+host+' (recruiter OR careers OR contact) email',
  ]:[
    'site:'+host+' "'+company.name+'" ("talent acquisition" OR recruiter OR "human resources") email',
    'site:'+host+' ("'+title+'" OR team OR leadership) contact email',
  ];
  const responses=await Promise.all(queries.map(async q=>{
    try{
      const url=new URL('https://api.search.brave.com/res/v1/web/search');
      url.searchParams.set('q',q);url.searchParams.set('count','12');
      const r=await fetch(url,{headers:{Accept:'application/json','X-Subscription-Token':key},signal});
      if(!r.ok)return null;
      return (await r.json()).web?.results?.map(x=>x.url)??[];
    }catch{return null;}
  }));
  return {urls:responses.flatMap(r=>r??[]),available:responses.some(Boolean)};
}
export async function discover(companyName,role,key){
  const company=companies.find(c=>c.name===companyName);
  if(!company||!Object.hasOwn(roles,role)||!company.practices[role])return null;
  return crawlCompany(company,role,key);
}
export async function findCompanyContacts(record,key){
  const company=companies.find(c=>c.name===record.directoryName);
  if(!company&&!record.website)return {people:[],shared:[],listed:[],checked:0,indexSearched:null};
  return crawlCompany(company??{name:record.name,source:record.website,contacts:[]},'',key,
    {includeProfiles:true,allDepartments:true,companyName:record.name,website:record.website,dynamic:!company,
      sources:record.sources,careerHosts:record.careerHosts,
      trustedHosts:record.id?.startsWith('employer-')?[hostOf(record.website),...(record.careerHosts??[])]:[]});
}
async function publicDns(host,signal) {
  try{
    const url=new URL('https://cloudflare-dns.com/dns-query');
    url.search=new URLSearchParams({name:host,type:'A'});
    const r=await fetch(url,{signal,headers:{Accept:'application/dns-json'}});
    if(!r.ok)return false;
    const records=((await r.json()).Answer??[]).filter(x=>x.type===1);
    return records.length>0&&records.every(x=>{
      const [a,b,c,d]=x.data.split('.').map(Number);
      return [a,b,c,d].every(n=>Number.isInteger(n)&&n>=0&&n<256)&&
        a>0&&a!==10&&a!==127&&a<224&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&
        !(a===192&&(b===168||b===0))&&!(a===100&&b>=64&&b<=127)&&!(a===198&&(b===18||b===19));
    });
  }catch{return false;}
}
export async function readPublicHomepage(host,signal) {
  const allowed=[host];
  let url='https://'+host+'/';
  for(let redirects=0;redirects<3;redirects++){
    const {hostname,origin}=new URL(url);
    if(!await publicDns(hostname,signal))return null;
    const robots=await fetchText(origin+'/robots.txt',{signal,accept:'text/plain',maxBytes:128000,allowRedirect:true});
    const robotsRedirect=robots.redirect&&candidate(robots.redirect,origin,allowed);
    if(robotsRedirect&&new URL(robotsRedirect).pathname==='/robots.txt'&&new URL(robotsRedirect).origin!==origin){
      url=new URL(robotsRedirect).origin+'/';
      continue;
    }
    if(typeof robots.text==='string'?!robotRules(robots.text).allows(url):![404,410].includes(robots.status))return null;
    const result=await fetchText(url,{signal,allowRedirect:true,maxBytes:350000,headOnly:true});
    if(result.text)return {url,text:result.text};
    url=result.redirect&&candidate(result.redirect,url,allowed);
    if(!url)return null;
  }
  return null;
}
async function crawlCompany(company,role,key,options={}){
  const allowed=[...new Set([hostOf(company.source),...(options.website?[hostOf(options.website)]:[]),...(aliases[company.name]??[]),
    ...(options.careerHosts??[]).map(host=>host.replace(/^www\./,''))])];
  const pageLimit=options.allDepartments?34:LIMIT;
  const signal=AbortSignal.timeout(options.allDepartments?12500:10500);
  const sites=new Map();
  const trustedHosts=new Set((options.trustedHosts??[]).map(host=>host.replace(/^www\./,'')));
  const requiresDns=url=>options.dynamic&&!trustedHosts.has(hostOf(url));
  const unavailable=reason=>({allows:()=>false,sitemaps:[],reason});
  async function readPolicy(url){
    if(requiresDns(url)&&!await publicDns(new URL(url).hostname,signal))return unavailable('dns');
    const requestOptions={signal,accept:'text/plain',maxBytes:128000};
    let result=await fetchText(url,{...requestOptions,allowRedirect:true});
    const target=result.redirect&&candidate(result.redirect,url,allowed);
    if(target&&new URL(target).pathname==='/robots.txt'&&
      (!requiresDns(target)||new URL(target).hostname===new URL(url).hostname||await publicDns(new URL(target).hostname,signal))){
      result=await fetchText(target,requestOptions);
    }
    // RFC 9309 treats an unavailable robots file as distinct from a
    // restriction on a page. Keep the conservative rule for discovered hosts.
    if(result.status===404||result.status===410||result.status===403&&trustedHosts.has(hostOf(url)))return robotRules('');
    if(typeof result.text==='string')return robotRules(result.text);
    if(result.status===429)return unavailable('rate-limited');
    return unavailable(result.status===401||result.status===403?'access-denied':'robots-unreachable');
  }
  function policy(url){
    const origin=new URL(url).origin;
    if(!sites.has(origin))sites.set(origin,readPolicy(origin+'/robots.txt'));
    return sites.get(origin);
  }
  async function publicPage(url,accept='text/html',redirects=2) {
    const rules=await policy(url);
    if(!rules.allows(url))return {url,reason:rules.reason??'robots-blocked'};
    const result=await fetchText(url,{signal,accept,allowRedirect:redirects>0,
      maxBytes:accept==='text/html'?MAX_HTML_BYTES:1000000});
    const next=result.redirect&&candidate(result.redirect,url,allowed);
    if(next&&next!==url)return publicPage(next,accept,redirects-1);
    return {...result,url};
  }
  const origin=new URL(company.source).origin;
  const pages=new Map(),visited=new Set(),checked=new Set(),named=new Map(),shared=new Map(),profiles=new Map();
  const boards=new Set(),boardTasks=[],platforms=new Set();
  const oversized=new Set();
  const failures=new Map();
  const matchesSource=url=>priority.test(url)||options.allDepartments&&editorial.test(url);
  const rankSource=url=>options.allDepartments&&employeeSources.test(url)?23:contactPriority.test(url)?19:16;
  function queue(href,base,rank){
    const url=candidate(href,base,allowed);
    if(!url||visited.has(url)||ignored.test(url)||/\.(?:pdf|png|jpg|zip|xml|gz|css|js|jpeg|svg|webp|mp4)$/i.test(new URL(url).pathname))return;
    if(pages.size<400||pages.has(url))pages.set(url,Math.max(pages.get(url)??0,rank));
  }
  queue(company.source,origin,30);
  if(options.website)queue(options.website,origin,29);
  for(const source of options.sources??[]){
    if(source.label==='Careers'||priority.test(new URL(source.url).pathname))queue(source.url,origin,27);
  }
  for(const c of company.contacts){if(c.source)queue(c.source,origin,28);}
  for(const page of recruitingPages[company.name]??[])queue(page,origin,29);
  queue(origin,origin,22);
  for(const path of ['/careers/','/jobs/','/team/','/about/','/contact/','/leadership/']){
    queue(path,origin,options.includeProfiles?21:8);
  }
  if(options.allDepartments){
    const primary=options.website??origin;
    for(const path of ['/staff/','/people/','/blog/','/authors/','/directory/'])queue(path,primary,options.website?21:15);
  }
  const sitemapSearch=(async()=>{
    const robot=await policy(origin);
    const locations=(robot.sitemaps.length?robot.sitemaps:[origin+'/sitemap.xml']).slice(0,2);
    const read=async value=>{
      const url=candidate(value,origin,allowed);
      if(!url)return [];
      const {text}=await publicPage(url,'application/xml,text/xml,*/*');
      return sitemapUrls(text);
    };
    const links=(await Promise.all(locations.map(read))).flat();
    const indexes=links.filter(u=>/\.xml$/i.test(u)).sort((a,b)=>Number(priority.test(b))-Number(priority.test(a))).slice(0,2);
    links.push(...(await Promise.all(indexes.map(read))).flat());
    for(const url of links.map(u=>candidate(u,origin,allowed)).filter(u=>u&&matchesSource(new URL(u).pathname))
      .sort((a,b)=>rankSource(b)-rankSource(a)).slice(0,60)){
      queue(url,origin,rankSource(url)-4);
    }
  })().catch(()=>{});
  let indexSearched;
  const indexSearch=key?webIndex(company,role,key,signal,options.allDepartments).then(result=>{
    indexSearched=result.available;
    for(const url of result.urls)queue(url,origin,25);
  }):Promise.resolve();
  function add(map,contact){
    const key=contact.email.toLowerCase();
    const current=map.get(key);
    if(options.allDepartments&&current){
      const fields=value=>Number(Boolean(value.role))+Number(Boolean(value.department));
      if(fields(contact)>fields(current)||fields(contact)===fields(current)&&current.note&&!contact.note)map.set(key,contact);
      return;
    }
    if(!current || (current.note&&!contact.note) || scoreContact(contact,role)>scoreContact(current,role)){
      map.set(key,contact);
    }
  }
  for(const contact of company.contacts){
    if(!contact.email&&contact.name)profiles.set(contact.name.toLowerCase(),{...contact,source:contact.source??company.source});
    if(options.allDepartments||!contact.email)continue;
    add(contact.name?named:shared,{...contact,source:contact.source??company.source});
  }
  function collect(html,url,extra={}){
    if(checked.has(url))return;
    // Large site builders ship runtime scripts and styling inside the page.
    // Keep structured person data, which the contact parser uses.
    const markup=html.length>1000000?html.replace(/<(script|style)\b([^>]*)>[\s\S]*?<\/\1\s*>/gi,(element,tag,attributes)=>
      tag.toLowerCase()==='script'&&/\btype\s*=\s*["']?application\/ld\+json\b/i.test(attributes)?element:''):html;
    const found=readContacts(markup,url,allowed,role,{...options,...extra});
    checked.add(url);
    for(const contact of found.named)add(named,contact);
    for(const inbox of found.shared)add(shared,inbox);
    for(const person of found.profiles){
      const name=person.name.toLowerCase();
      if(!profiles.has(name)||person.profile)profiles.set(name,person);
    }
    return found;
  }
  function checkBoard(link,source){
    const board=publicJobBoard(link,source);
    if(!board||boards.has(board.api)||boards.size>=4)return;
    boards.add(board.api);
    boardTasks.push(readPublishedJobs(board,signal).then(jobs=>{
      if(jobs.length)platforms.add(board.label);
      for(const job of jobs)collect(job.content,job.url,{publishedJob:true});
    }).catch(()=>{}));
  }
  async function visit(url){
    const page=await publicPage(url);
    if(page.redirect)checkBoard(page.redirect,page.url);
    if(page.tooLarge)oversized.add(page.url);
    if(typeof page.text!=='string'||!page.text){
      const reason=page.reason??(page.status===401||page.status===403?'access-denied':page.status===429?'rate-limited':
        page.unreachable?'unreachable':null);
      if(reason)failures.set(reason,(failures.get(reason)??0)+1);
      return;
    }
    const found=collect(page.text,page.url);
    for(const link of found?.links??[]){
      if(matchesSource(link))queue(link,page.url,rankSource(link));
      checkBoard(link,page.url);
    }
  }
  try{
    while(visited.size<pageLimit&&!signal.aborted&&(options.allDepartments||named.size<5)){
      if(visited.size===5||!pages.size)await Promise.all([sitemapSearch,indexSearch]);
      const next=[...pages].sort((a,b)=>b[1]-a[1]).slice(0,Math.min(5,pageLimit-visited.size));
      if(!next.length)break;
      for(const [url] of next){pages.delete(url);visited.add(url);}
      await Promise.allSettled(next.map(([url])=>visit(url)));
    }
  }finally{await Promise.allSettled([sitemapSearch,indexSearch,...boardTasks]);}
  const unique=new Map();
  for(const c of [...named.values()].sort((a,b)=>scoreContact(b,role)-scoreContact(a,role))){
    const key=c.name.normalize('NFKC').toLowerCase();
    if(!unique.has(key))unique.set(key,{...c,profile:profiles.get(key)?.profile});
  }
  const listed=[...profiles].filter(([name])=>!unique.has(name)).map(([,person])=>person);
  const people=options.allDepartments?[...named.values()].sort((a,b)=>scoreContact(b,role)-scoreContact(a,role)||a.name.localeCompare(b.name)):
    [...unique.values()].slice(0,5);
  const reason=oversized.size?'too-large':[...failures].sort((a,b)=>b[1]-a[1])[0]?.[0];
  return {people,shared:options.allDepartments?[...shared.values()]:[...shared.values()].slice(0,3),listed,platforms:[...platforms].sort(),
    checked:checked.size,reason:checked.size?undefined:reason,indexSearched:indexSearched??null,checkedAt:new Date().toISOString()};
}

