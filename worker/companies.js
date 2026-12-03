import {companies} from '../dist/catalog.js';
import {parse} from 'parse5';
import {readPublicHomepage} from './discovery.js';
import {listedEmployers} from './listed-employers.js';

const verifiedCompanies=[
  {id:'verified-vetic',name:'Vetic',industry:'Veterinary services',location:'India',website:'https://vetic.in/',
    description:'Vetic operates a network of pet clinics in India. Its clinics offer veterinary consultations, vaccinations, diagnostic tests, surgery, emergency care, and grooming.',
    sources:[{label:'Vetic services',url:'https://vetic.in/'},{label:'Clinic locations',url:'https://vetic.in/clinics-locator'},{label:'Careers',url:'https://vetic.in/careers'}]},
  {id:'verified-digitide',name:'Digitide Solutions',industry:'IT and business process services',location:'India',website:'https://www.digitide.com/',
    description:'Digitide helps companies run and modernize their operations. It offers AI and data services, IT consulting, and outsourced business processes, with software for HR, payroll, insurance, and customer service.',
    sources:[{label:'Digitide overview',url:'https://www.digitide.com/about-us/'},{label:'Products and platforms',url:'https://www.digitide.com/products-and-platforms/'},{label:'Careers',url:'https://www.digitide.com/careers/'}]},
];

const official = {
  'Quantzig': ['Provides analytics consulting, including dashboards and tools that help businesses use their data.'],
  'Analytix Data': ['Builds reporting and business intelligence tools, and helps companies analyze and manage their data.'],
  'B2K Analytics': ['Provides financial research, credit assessment and consulting for businesses and investors.'],
  'Sonexa Technologies': ['Builds business software, web applications and cloud systems, and provides design and testing services.'],
  'Depex Technologies': ['Develops business software and offers cloud integration, automation and machine learning services.'],
  'Arvato Systems': ['Provides IT consulting, software development and cloud infrastructure services for businesses.'],
  'Studio iQ': ['Produces advertising and digital content, and provides media planning, design and web development.'],
  'BrandBuzz Advertising': ['Runs advertising campaigns and provides branding, search marketing and content production.'],
  'Finiteloop': ['Designs and builds business software, including digital products, interfaces and machine learning systems.'],
  'Vaelix': ['Designs and builds interfaces for websites and mobile products.'],
  'SAVR': ['Operates a Swedish investment platform where customers can invest in funds and other financial products.','https://savr.com/'],
  'Konecranes': ['Makes cranes, hoists and port equipment and provides maintenance, spare parts and software for material handling.','https://www.konecranes.com/','https://investors.konecranes.com/business-areas'],
  'Appmatics': ['Tests websites, applications and other digital products for software quality.'],
  'HAGER': ['Helps companies find executives and other specialists through search and recruitment services.'],
};

const business = /\b(?:compan(?:y|ies)|business|corporation|manufacturer|conglomerate|publisher|provider|firm|operator|start[- ]?up|retailer|consultancy|franchise|agency|brand|studio|record label|commercial bank|investment bank|banking group|cooperative|airline|enterprise|hardware store|newspaper)\b/i;
const historic=/\b(?:former|defunct|dissolved)\b/i;
const creativeWork=/\b(?:studio album|live album|soundtrack|music video|fictional (?:character|company)|film directed by)\b/i;
const knownWebsites={Q621231:'https://www.thebeatles.com/'};
const siteHeaders={Accept:'application/json','User-Agent':'RoleAtlas/1.0 (https://roleatlas-career-workspace.luckyfern128.chatgpt.site/)'};
const normalize = value => value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const tokenMatch=(name,query)=>(' '+normalize(name)+' ').includes(' '+normalize(query)+' ');
const lookupName=value=>normalize(value).replace(/(?:\s+(?:private|pvt|limited|ltd|inc|llc|llp|plc|gmbh|corporation|corp))+$/,'');
const sentence = value => value?.replace(/\s+/g,' ').trim().slice(0,850) ?? '';
const wiki = title => 'https://en.wikipedia.org/wiki/'+encodeURIComponent(title.replaceAll(' ','_'));
const wikidata = id => 'https://www.wikidata.org/wiki/'+id;
const supportedSuffixes=['com','in','co.in','io'];
const discoveryId=/^website-([a-z0-9][a-z0-9-]{1,47}[a-z0-9])\.(com|in|co\.in|io)$/;
export const isCompanyId=id=>/^(?:directory-\d{1,2}|Q[1-9]\d{0,11})$/.test(id)||discoveryId.test(id)||
  verifiedCompanies.some(c=>c.id===id)||listedEmployers.some(c=>c.id===id);

async function wikimedia(domain,params,signal) {
  const url=new URL('https://'+domain+'/w/api.php');
  url.search=new URLSearchParams({...params,format:'json',formatversion:'2'});
  const response=await fetch(url,{headers:siteHeaders,signal});
  if(!response.ok)throw new Error('Company information source is unavailable.');
  const result=await response.json();
  if(result.error)throw new Error('Company information source is unavailable.');
  return result;
}
function localCompany(index) {
  const company=companies[index];
  if(!company)return null;
  const [overview,homepage,source]=official[company.name];
  return {
    id:'directory-'+index,name:company.name,industry:company.industry,description:overview,
    website:homepage??new URL('/',company.source).href,
    sources:[{label:'Company overview source',url:source??company.source}],
    location:company.location,directoryName:company.name
  };
}
// Official URLs are accepted from the employer directory or the organization’s
// Wikidata website statement. Marketplace and profile links cannot become crawl targets.
export function officialWebsite(input) {
  if(typeof input!=='string'||input.length>500)return null;
  try {
    const url=new URL(input);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port)return null;
    const host=url.hostname;
    if(!/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]{1,62}$/i.test(host)||
       /(?:^|\.)(?:local|test|example|internal|invalid|onion|localhost|arpa|linkedin\.com|naukri\.com|facebook\.com|wikipedia\.org|wikidata\.org|github\.com|google\.com|youtube\.com|x\.com|twitter\.com|chatgpt\.site|workers\.dev)$/i.test(host))return null;
    url.protocol='https:';
    url.hash='';url.search='';
    return url.href;
  } catch {return null;}
}
function fromEntity(entity,extract) {
  if(!entity?.id)return null;
  const description=entity.descriptions?.en?.value??'';
  const name=entity.labels?.en?.value??extract?.title;
  const title=entity.sitelinks?.enwiki?.title??extract?.title;
  const industry=description||extract?.pageprops?.['wikibase-shortdesc']||'';
  if(!name||!business.test(industry)||historic.test(industry)||creativeWork.test(industry))return null;
  const officialClaims=(entity.claims?.P856??[]).filter(claim=>claim.rank!=='deprecated'&&!claim.qualifiers?.P582);
  const websites=officialClaims.map(claim=>({url:officialWebsite(claim.mainsnak?.datavalue?.value),
    preferred:claim.rank==='preferred',english:(claim.qualifiers?.P407??[]).some(q=>q.datavalue?.value?.id==='Q1860')})).filter(w=>w.url);
  websites.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||
    Number(new URL(b.url).pathname==='/')-Number(new URL(a.url).pathname==='/')||Number(b.english)-Number(a.english));
  const website=knownWebsites[entity.id]??websites[0]?.url??null;
  const summary=sentence(extract?.extract);
  return {id:entity.id,name:title?.startsWith(name)&&title!==name?title:name,industry,
    description:summary||sentence(industry),website,
    sources:[...(summary&&title?[{label:'Wikipedia company overview',url:wiki(title)}]:[]),
      ...(entity.id==='Q621231'?[{label:'Website ownership',url:'https://www.thebeatles.com/terms'}]:[]),
      {label:'Wikidata company record',url:wikidata(entity.id)}]};
}
async function entities(ids,signal) {
  if(!ids.length)return {};
  const result=await wikimedia('www.wikidata.org',{action:'wbgetentities',ids:ids.join('|'),
    props:'labels|descriptions|claims|sitelinks',languages:'en',sitefilter:'enwiki'},signal);
  return result.entities??{};
}
const intro={prop:'pageprops|extracts',exintro:'1',explaintext:'1',exsentences:'2'};
function officialName(value) {
  return normalize(value).replace(/\b(?:private|pvt|limited|ltd|inc|llc|plc|gmbh)\b/g,'').replace(/[^a-z0-9]/g,'');
}
function metadata(html) {
  const head=parse(html).childNodes.find(node=>node.tagName==='html')?.childNodes.find(node=>node.tagName==='head');
  const fields=new Map();
  for(const node of head?.childNodes??[]){
    if(node.tagName==='title')fields.set('title',node.childNodes[0]?.value??'');
    if(node.tagName!=='meta')continue;
    const attributes=Object.fromEntries(node.attrs.map(attr=>[attr.name,attr.value]));
    const key=attributes.property||attributes.name;
    if(key&&attributes.content&&!fields.has(key))fields.set(key,attributes.content);
  }
  return fields;
}
async function companyFromWebsite(host,slug,signal) {
  const page=await readPublicHomepage(host,signal).catch(()=>null);
  if(!page)return null;
  const fields=metadata(page.text);
  const names=[fields.get('og:site_name'),fields.get('application-name'),fields.get('title'),fields.get('og:title')]
    .filter(Boolean).flatMap(name=>name.split(/\s+[|–—-]\s+|\|/));
  const description=sentence(fields.get('description')||fields.get('og:description'));
  const title=names.find(name=>officialName(name)===slug)||
    names.find(name=>normalize(name).split(' ').some((_,index,words)=>officialName(words.slice(0,index+1).join(' '))===slug));
  if(!title||description.length<30||!/\b(?:services?|solutions?|products?|company|stores?|shop|consulting|platform|clinics?|software|business(?:es)?|technology|group|design|training|manufactur(?:es|ing|er)|team|customers|built|deliver(?:s|ing)?)\b/i.test(description+' '+names.join(' ')))return null;
  if(/\b(?:domain (?:is )?for sale|buy this domain|parked domain|coming soon|under construction|domain parking)\b/i.test(description+' '+names.join(' ')))return null;
  return {id:'website-'+host,name:title.trim(),website:page.url,description,
    sources:[{label:'Company website description',url:page.url}]};
}
async function discoverWebsites(query) {
  const slug=officialName(query);
  if(!/^[a-z][a-z0-9]{2,48}$/.test(slug))return [];
  const signal=AbortSignal.timeout(4500);
  const results=await Promise.all(supportedSuffixes.map(suffix=>companyFromWebsite(slug+'.'+suffix,slug,signal)));
  return results.filter(Boolean);
}
export async function findCompanies(query) {
  const queryName=lookupName(query);
  const exact=listedEmployers.filter(c=>[c.name,...c.aliases].some(name=>lookupName(name)===queryName));
  if(exact.length)return {matches:exact,partial:false};
  const local=[...listedEmployers.filter(c=>[c.name,...c.aliases].some(name=>tokenMatch(name,queryName))),
    ...verifiedCompanies.filter(c=>tokenMatch(c.name,query)),
    ...companies.map((c,index)=>tokenMatch(c.name,query)?localCompany(index):null).filter(Boolean)];
  const signal=AbortSignal.timeout(7200);
  const requests=await Promise.allSettled([
    wikimedia('en.wikipedia.org',{action:'query',generator:'search',gsrsearch:'intitle:"'+query.replace(/["\\]/g,' ')+'" company',gsrlimit:'16',...intro},signal),
    wikimedia('www.wikidata.org',{action:'wbsearchentities',search:query,language:'en',limit:'15',type:'item'},signal),
  ]);
  const pages=requests[0].value?.query?.pages??[];
  const items=requests[1].value?.search??[];
  const extracts=pages.filter(p=>p.pageprops?.wikibase_item&&p.pageprops.disambiguation===undefined&&tokenMatch(p.title,query)&&
    !/^(?:history|list|outline|merger|acquisition|criticism) of /i.test(p.title));
  const byId=new Map(extracts.map(p=>[p.pageprops.wikibase_item,p]));
  const ids=[...new Set([...extracts.filter(p=>business.test(p.pageprops['wikibase-shortdesc']??p.extract??'')).map(p=>p.pageprops.wikibase_item),
    ...items.filter(i=>business.test(i.description??'')&&(tokenMatch(i.label,query)||normalize(i.match?.text??'')===normalize(query))).map(i=>i.id)])].slice(0,15);
  let records={};
  let partial=requests.some(r=>r.status==='rejected');
  try{records=await entities(ids,signal);}catch{partial=true;}
  const others=ids.map(id=>fromEntity(records[id]??(byId.has(id)?{id}:null),byId.get(id))).filter(Boolean)
    .sort((a,b)=>Number(normalize(b.name)===normalize(query))-Number(normalize(a.name)===normalize(query))||Number(!!b.website)-Number(!!a.website));
  const web=local.length||others.some(c=>c.website)?[]:await discoverWebsites(query);
  const seen=new Set();
  const matches=[...local,...others,...web].filter(item=>{
    const name=normalize(item.name).replace(/\b(?:ltd|inc|llc|plc|oyj|gmbh|limited|corp)\b/g,'').trim();
    const domain=item.website?new URL(item.website).hostname.replace(/^www\./,''):'';
    const key=domain+'|'+name;
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  }).slice(0,8);
  return {matches,partial};
}
export async function getCompany(id) {
  const verified=verifiedCompanies.find(company=>company.id===id)??listedEmployers.find(company=>company.id===id);
  if(verified)return verified;
  if(/^directory-\d{1,2}$/.test(id))return localCompany(Number(id.slice(10)));
  const hostname=id.match(discoveryId);
  if(hostname)return companyFromWebsite(hostname[1]+'.'+hostname[2],hostname[1],AbortSignal.timeout(4500));
  if(!/^Q[1-9]\d{0,11}$/.test(id))return null;
  const signal=AbortSignal.timeout(7200);
  const entity=(await entities([id],signal))[id];
  const title=entity?.sitelinks?.enwiki?.title;
  let extract;
  if(title){
    try{extract=(await wikimedia('en.wikipedia.org',{action:'query',titles:title,...intro},signal)).query?.pages?.[0];}catch{}
  }
  return fromEntity(entity,extract);
}

