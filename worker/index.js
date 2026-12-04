import assets from 'site-assets';
import {discover,findCompanyContacts} from './discovery.js';
import {findCompanies,getCompany,isCompanyId} from './companies.js';
import {discoverEmployers,searchCriteria} from './employer-search.js';

const recent = new Map();
const cacheDuration = 1000 * 60 * 15;
const privateHeaders={'Cache-Control':'private, no-store'};
const json=(data,status=200)=>Response.json(data,{status,headers:privateHeaders});
function remember(key,result){
  if(recent.size>=120)recent.delete(recent.keys().next().value);
  recent.set(key,{result,timestamp:Date.now()});
}
function current(key){
  const cached=recent.get(key);
  return cached&&Date.now()-cached.timestamp<cacheDuration?cached.result:null;
}
function sameOrigin(request){
  const origin=request.headers.get('Sec-Fetch-Site');
  return !origin||origin==='same-origin'||origin==='none';
}
async function companyLookup(request,env) {
  if(!sameOrigin(request))return json({error:'Open search from RecruitFlow.'},403);
  const url=new URL(request.url);
  try {
    if(url.pathname==='/api/companies'){
      const query=url.searchParams.get('q')?.normalize('NFKC').replace(/\s+/g,' ').trim()??'';
      if(query.length<2||query.length>90||!/[\p{L}\p{N}]/u.test(query))return json({error:'Enter a company name between 2 and 90 characters.'},400);
      const key=JSON.stringify(['companies',query.toLowerCase()]);
      const stored=current(key);
      if(stored)return json(stored);
      const found=await findCompanies(query);
      if(found.matches.length)remember(key,found);
      return json(found);
    }
    const id=url.searchParams.get('id')??'';
    const employer=url.searchParams.get('employer')?.trim();
    if(!id && employer){
      if(employer.length>90 || !/\p{L}/u.test(employer) || /[\u0000-\u001f]/.test(employer))return json({error:'Choose an employer.'},400);
      const key=JSON.stringify(['employer-leads',employer]);
      const cached=current(key);
      if(cached && url.searchParams.get('refresh')!=='1')return json(cached);
      const company={name:employer,website:null};
      const contacts=await findCompanyContacts(company,env.LANGSEARCH_API_KEY);
      const result={company,contacts};
      if(contacts.indexSearched)remember(key,result);
      return json(result);
    }
    if(!isCompanyId(id))return json({error:'Choose a company.'},400);
    const key=JSON.stringify(['company-contacts',id]);
    const stored=url.searchParams.get('refresh')==='1'?null:current(key);
    if(stored)return json(stored);
    const company=await getCompany(id);
    if(!company)return json({error:'Company record is unavailable.'},404);
    const contacts=await findCompanyContacts(company,env.LANGSEARCH_API_KEY);
    if(!contacts.checked&&contacts.reason)console.info('Company contact scan incomplete',id,contacts.reason);
    const result={company,contacts};
    if(contacts.checked||contacts.webStatus==='searched')remember(key,result);
    return json(result);
  } catch {
    return json({error:'The company lookup is temporarily unavailable. Try again.'},502);
  }
}
async function contactResult(request, env) {
  const url=new URL(request.url);
  const site=request.headers.get('Sec-Fetch-Site');
  if(site&&site!=='same-origin'&&site!=='none')return new Response(null,{status:403});
  const company=url.searchParams.get('company');
  const role=url.searchParams.get('role');
  if(!company||company.length>100||!role||role.length>20)return Response.json({error:'Choose a company and role.'},{status:400});
  const key=JSON.stringify([company,role]);
  const headers={'Cache-Control':'private, no-store'};
  const cached=recent.get(key);
  if(url.searchParams.get('refresh')!=='1'&&cached&&Date.now()-cached.timestamp<cacheDuration)return Response.json(cached.result,{headers});
  try {
    const result=await discover(company,role,env.LANGSEARCH_API_KEY);
    if(!result)return Response.json({error:'This company does not match the selected directory role.'},{status:404,headers});
    if(result.checked>0)remember(key,result);
    return Response.json(result,{headers});
  } catch {
    return Response.json({error:'The contact search is temporarily unavailable.'},{status:502,headers});
  }
}
export default {
  async fetch(request,env={}){
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    const {pathname}=new URL(request.url);
    if(pathname==='/api/employer-discovery' && request.method==='GET'){
      if(!sameOrigin(request))return json({error:'Open search from RecruitFlow.'},403);
      const criteria=searchCriteria(new URL(request.url).searchParams);
      if(!criteria)return json({error:'Select a role or recognized résumé terms.'},400);
      const cacheKey=JSON.stringify(['employer-discovery',criteria]);
      const stored=current(cacheKey);
      if(stored)return json(stored);
      const found=await discoverEmployers(criteria,env.LANGSEARCH_API_KEY,AbortSignal.timeout(12000));
      if(found.status==='searched')remember(cacheKey,found);
      return json(found);
    }
    if(pathname==='/api/contacts'&&request.method==='GET')return contactResult(request,env);
    if((pathname==='/api/companies'||pathname==='/api/company-contacts')&&request.method==='GET')return companyLookup(request,env);
    const entry=assets[pathname==='/'?'/index.html':pathname];
    if(!Array.isArray(entry))return new Response('Not found',{status:404});
    const [type,encoded]=entry;
    const bytes=request.method==='HEAD'?null:Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return new Response(bytes,{headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'}});
  }
};

