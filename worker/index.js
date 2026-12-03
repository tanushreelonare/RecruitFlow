import assets from 'site-assets';
import {discover} from './discovery.js';

const recent = new Map();
const cacheDuration = 1000 * 60 * 15;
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
    const result=await discover(company,role,env.BRAVE_SEARCH_API_KEY);
    if(!result)return Response.json({error:'This company does not match the selected directory role.'},{status:404,headers});
    if(result.checked>0)recent.set(key,{result,timestamp:Date.now()});
    return Response.json(result,{headers});
  } catch {
    return Response.json({error:'The contact search is temporarily unavailable.'},{status:502,headers});
  }
}
export default {
  async fetch(request,env={}){
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    const {pathname}=new URL(request.url);
    if(pathname==='/api/contacts'&&request.method==='GET')return contactResult(request,env);
    const entry=assets[pathname==='/'?'/index.html':pathname];
    if(!Array.isArray(entry))return new Response('Not found',{status:404});
    const [type,encoded]=entry;
    const bytes=request.method==='HEAD'?null:Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return new Response(bytes,{headers:{'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'}});
  }
};

