import { parse } from 'parse5';

const recruiting = /\b(talent acquisition|talent partner|recruit(?:er|ing|ment)|human resources|people (?:&|and) culture|people officer|people operations|personalreferent|personalgewinnung|personalleitung|rekruttering|rekrytering|rekrutierung|HR)\b/i;
const titles = /\b(?:global |senior |lead |technical |campus |head of |director of |vp of |chief )?(?:talent acquisition(?: (?:specialist|partner|manager|lead|expert|consultant|advisor|coordinator|director|associate))?|(?:technical |corporate )?recruiter|recruit(?:ing|ment) (?:specialist|partner|manager|lead|consultant|advisor|coordinator|director)|human resources(?: (?:manager|business partner|director|specialist|coordinator))?|HR (?:business partner|manager|director|specialist|coordinator|executive|lead)|people (?:&|and) culture(?: (?:manager|partner|director|specialist|lead))?|people operations (?:manager|director|lead)|personalreferent(?:in)?|personalleitung)\b/gi;
const departmentTitle = /\b(?:chief [a-z]+ officer|co-founder|founder|(?:head|director|manager|lead|vice president) of [a-z][a-z &-]{2,35}|(?:senior |staff |principal |lead )?(?:software |data |cloud |machine learning |QA |frontend |backend |full.stack |platform )?(?:engineer|developer|analyst|designer|product manager|engineering manager|design lead|marketing manager|finance manager|creative director))\b/gi;
const namePattern = /(?:\p{Lu}[\p{L}\p{M}'’.-]{1,34})(?:\s+\p{Lu}[\p{L}\p{M}'’.-]{1,34}){1,4}/gu;
const emailPattern = /[\w.!%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const sharedLocal = /^(?:h[.-]?r|careers?|karriere|jobs?|recruit(?:ing|ment)?|talent(?:[._-]acquisition)?|bewerbung|workwithus|internships?|intern)(?:[._-](?:team|desk|india|in|uk|us|de))?$/i;
const ignoredTags = new Set(['script','style','noscript','template','svg','head','button','nav','input','form']);
const blockTags = new Set(['div','section','article','li','p','h1','h2','h3','h4','h5','h6','br','td','tr','header','footer','address','aside','dt','dd']);
const tidy = text => text.replace(/\s+/g,' ').trim();
const normal = text => text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'');
const tokens = text => normal(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const label = (node, key) => node.attrs?.find(a=>a.name===key)?.value;
const personPage = /\/(?:people|our-people|our-team|team|leadership|management|recruiters|executives)(?:\/|$)/i;
const leadership = /\b(?:co-founder|founder|(?:executive |board )chair(?:person)?|chief [a-z ]{2,30} officer|CEO|CTO|CFO|COO|(?:senior |executive )?vice president(?:[, ]+(?:of )?[a-z][a-z& -]{2,38})?|(?:head|director|lead|manager) of [a-z][a-z& -]{2,44})\b/i;
const personTitle = new RegExp(titles.source+'|'+leadership.source+'|'+departmentTitle.source,'i');
const isName = value => value.length<=85 && /^(?:\p{Lu}[\p{L}\p{M}'’.-]{1,30})(?:\s+\p{Lu}[\p{L}\p{M}'’.-]{1,30}){1,4}$/u.test(value);
function textOf(node) {
  if(node.nodeName==='#text')return node.value;
  if(ignoredTags.has(node.tagName))return '';
  return (node.childNodes??[]).map(textOf).join(blockTags.has(node.tagName)?' ':'');
}
function publicProfile(href,base) {
  try{
    const url=new URL(href,base);
    if(url.protocol!=='https:'||url.username||url.password||url.port)return null;
    if(/(?:^|\.)linkedin\.com$/i.test(url.hostname)&&/^\/in\/[a-z0-9%-]+\/?$/i.test(url.pathname) ||
       /(?:^|\.)naukri\.com$/i.test(url.hostname)&&/^\/recruiters\/[a-z0-9%-]+\/?$/i.test(url.pathname)){
      url.search='';url.hash='';
      return url.href;
    }
  }catch{}
  return null;
}
function employerProfile(href,base){
  try{
    const url=new URL(href,base);
    const source=new URL(base);
    if(url.origin===source.origin&&url.href!==source.href&&personPage.test(url.pathname)&&
       /\/(?:people|team|leadership|management|recruiters|executives)\/[^/]+/i.test(url.pathname))return url.href;
  }catch{}
  return null;
}
function normalizedEmails(text) {
  return text.replace(/([\w.%+-])\s*(?:\[at\]|\(at\))\s*(?=[\w-]+\.)/gi,'$1@')
    .replace(/(?<=@[\w.-]{1,120})\s*(?:\[dot\]|\(dot\))\s*(?=[a-z])/gi,'.');
}
function documents(html) {
  const doc = parse(html);
  const links = [];
  const people = [];
  const headings = [];
  const chunks = [];
  function walk(node) {
    if (node.tagName==='script' && label(node,'type')==='application/ld+json') {
      try {
        const value=JSON.parse(node.childNodes[0]?.value??'');
        const todo=[value];
        while(todo.length) {
          const item=todo.pop();
          if(!item||typeof item!=='object')continue;
          if((Array.isArray(item['@type'])?item['@type']:[item['@type']]).some(t=>t==='Person'||t==='https://schema.org/Person'))people.push(item);
          todo.push(...Object.values(item).filter(v=>v&&typeof v==='object'));
        }
      } catch { /* Ignore malformed structured metadata. */ }
    }
    if(ignoredTags.has(node.tagName))return;
    if(/^h[1-5]$/.test(node.tagName??''))headings.push(node);
    if(node.nodeName==='#text'){chunks.push(node.value);return;}
    if(node.tagName==='a') {
      const href=label(node,'href');
      if(href?.startsWith('mailto:')){
        try { chunks.push(' '+decodeURIComponent(href.slice(7).split('?')[0])+' '); } catch { /* Ignore invalid URLs. */ }
      } else if(href)links.push(href);
    }
    if(blockTags.has(node.tagName))chunks.push('\n');
    for(const child of node.childNodes??[])walk(child);
    if(blockTags.has(node.tagName))chunks.push('\n');
  }
  for(const child of doc.childNodes??[])walk(child);
  return {links,people,headings,text:normalizedEmails(chunks.join('').split('\n').map(tidy).filter(Boolean).join('\n'))};
}
function nearest(items,offset) {
  return [...items].sort((a,b)=>Math.abs(a.index-offset)-Math.abs(b.index-offset))[0];
}
function correspondingName(text, local, offset) {
  const localTokens=tokens(local.replace(/\.ext$/i,''));
  const found=[];
  for(const name of text.matchAll(namePattern)) {
    const parts=tokens(name[0]);
    for(let start=0;start<parts.length-1;start++){
      for(let end=start+2;end<=parts.length;end++){
        const group=parts.slice(start,end);
        const [first,last]=[group[0],group.at(-1)];
        if(!localTokens.includes(last) && !localTokens.includes(first))continue;
        const joined=group.join('');
        const emailName=localTokens.join('');
        if(emailName!==joined && emailName!==first+last && emailName!==first[0]+last && emailName!==last+first && emailName!==last+first[0])continue;
        const words=name[0].split(/\s+/).slice(start,end);
        if(emailName===first[0]+last && words[0].length<2)continue;
        found.push({value:words.join(' '),index:name.index+name[0].indexOf(words[0])});
      }
    }
  }
  return nearest(found,offset);
}
const typeOf = title => recruiting.test(title) ? 'Recruiting / HR' : 'Team contact';
const blockedPurpose = /(?:\b(?:privacy|data protection|press|media|investors?|accessibility|accommodation|disability|abuse|support|webmaster|sales)\b.{0,40}\b(?:contact|queries|questions|enquiries|inquiries|requests|team)\b|\b(?:press|media|accessibility|accommodation|disability|data protection|privacy)\b)/i;
function relevantTitle(role,title){
  const terms = {
    data:/data|analytics|business intelligence/i, software:/software|engineering|developer|platform|frontend|backend/i,
    design:/design|user experience|UX/i, ml:/machine learning|AI|data scien/i, cloud:/cloud|DevOps|infrastructure|platform/i,
    marketing:/marketing|growth|communications/i, creative:/creative|design|art director/i, finance:/finance|financial|accounting/i,
    hr:/human resources|people operations|HR/i, sales:/sales|business development|commercial/i, qa:/quality|testing|QA/i, product:/product/i
  };
  return terms[role]?.test(title)??false;
}
const suitable = (role,title) => recruiting.test(title)||relevantTitle(role,title)||(!role&&leadership.test(title));
export function scoreContact(contact, role){
  return (contact.kind==='Recruiting / HR'||contact.kind==='Recruiter work email'?100:0)+(relevantTitle(role,contact.role)?20:0);
}
export function readContacts(html,url,domains,role,{includeProfiles=false,companyName=''}={}){
  const doc=documents(html);
  const {pathname}=new URL(url);
  const jobPage = /(?:^|\/)(?:job|jobs|careers|vacancies|positions)\/[^/]+/.test(pathname);
  const note=jobPage?'Published on a job listing. Check its instructions before contacting this person.':undefined;
  const named=new Map(),shared=new Map(),profiles=new Map();
  function save(email,name,title,affiliation=false) {
    if(!isWorkEmail(email)||!name?.trim()||!title?.trim()||blockedPurpose.test(title)||/\bexample\b/i.test(name))return;
    const kind=typeOf(title);
    if(!suitable(role,title))return;
    if(includeProfiles&&kind==='Team contact'&&!affiliation&&!personPage.test(pathname))return;
    named.set(email.toLowerCase(),{email,name:tidy(name),role:tidy(title),kind,source:url,note});
  }
  function isWorkEmail(email){
    if(typeof email!=='string'||!new RegExp('^(?:'+emailPattern.source+')$','i').test(email)||email.length>180)return false;
    const [local,domain]=email.toLowerCase().split('@');
    return domains.some(host=>domain===host||domain.endsWith('.'+host))&&!/^(?:example|test|noreply|no-reply|your[._-]?(?:name|email))$/i.test(local);
  }
  function saveProfile(name,title,profile) {
    if(!includeProfiles||!isName(name)||!suitable(role,title)||blockedPurpose.test(title))return;
    const key=name.toLowerCase();
    if(!profiles.has(key)||profile)profiles.set(key,{name,role:title,kind:typeOf(title),source:url,profile});
  }
  for(const person of doc.people) {
    const address=person.email?.replace?.(/^mailto:/i,'');
    if(typeof person.name!=='string'||typeof person.jobTitle!=='string'||!relevantSource(person.name,person.jobTitle,doc.text))continue;
    const worksFor=Array.isArray(person.worksFor)?person.worksFor:[person.worksFor];
    const affiliation=companyName&&worksFor.some(e=>typeof e?.name==='string'&&normal(e.name)===normal(companyName));
    if(!includeProfiles||affiliation||personPage.test(pathname)){
      save(address,person.name,person.jobTitle,affiliation);
      const related=(Array.isArray(person.sameAs)?person.sameAs:[person.sameAs]).map(href=>href&&publicProfile(href,url)).find(Boolean);
      saveProfile(tidy(person.name),tidy(person.jobTitle),related);
    }
  }
  if(includeProfiles&&personPage.test(pathname)){
    const nameHeadings=doc.headings.filter(heading=>{
      const value=tidy(textOf(heading));
      return isName(value)&&!personTitle.test(value);
    });
    for(const heading of nameHeadings){
      const name=tidy(textOf(heading));
      if(!isName(name))continue;
      const first=heading.parentNode;
      for(const scope of [first,first?.parentNode]){
        if(!scope)continue;
        const body=tidy(textOf(scope));
        if(body.length>350||nameHeadings.filter(h=>h.parentNode===scope||h.parentNode?.parentNode===scope).length>1)continue;
        const title=tidy(body.slice(body.indexOf(name)+name.length)).match(personTitle)?.[0];
        if(!title)continue;
        const links=[];
        function findProfiles(node){
          const target=label(node,'href');
          if(target){const profile=publicProfile(target,url);if(profile)links.push(profile);}
          for(const child of node.childNodes??[])findProfiles(child);
        }
        findProfiles(scope);
        let profile=links.length===1?links[0]:undefined;
        let ancestor=heading.parentNode;
        for(let level=0;!profile&&ancestor&&level<4;level++,ancestor=ancestor.parentNode){
          const href=label(ancestor,'href');
          if(href)profile=publicProfile(href,url)??employerProfile(href,url);
        }
        saveProfile(name,title,profile);
        break;
      }
    }
  }
  for(const hit of doc.text.matchAll(emailPattern)){
    const email=hit[0].toLowerCase();
    if(!isWorkEmail(email)||named.has(email))continue;
    const local=email.split('@')[0];
    const start=Math.max(0,hit.index-220), offset=hit.index-start;
    const around=doc.text.slice(start,hit.index+email.length+150);
    if(sharedLocal.test(local)){
      const lineStart=doc.text.lastIndexOf('\n',hit.index-1)+1;
      const nextLine=doc.text.indexOf('\n',hit.index);
      const near=doc.text.slice(Math.max(lineStart,hit.index-100),nextLine<0?undefined:nextLine);
      if(!blockedPurpose.test(near)&&(/career|job|bewerbung|vacanc/i.test(pathname)||recruiting.test(near))) {
        shared.set(email,{email,kind:'Shared recruiting inbox',source:url,note});
      }
      continue;
    }
    const name=correspondingName(around,local,offset);
    if(!name||Math.abs(name.index-offset)>155)continue;
    const possibleTitles=[...around.matchAll(titles),...around.matchAll(departmentTitle)];
    const nearName=possibleTitles.filter(t=>Math.abs(t.index-name.index)<=80&&Math.abs(t.index-offset)<=125);
    const title=nearest(nearName,name.index);
    if(!title)continue;
    if(blockedPurpose.test(around.slice(Math.max(0,Math.min(name.index,title.index)-30),offset+email.length+8)))continue;
    save(email,name.value,title[0]);
  }
  return {links:doc.links,named:[...named.values()],shared:[...shared.values()],profiles:[...profiles.values()]};
}
function relevantSource(name,title,text) {
  const visible=normal(tidy(text));
  return visible.includes(normal(tidy(name)))&&visible.includes(normal(tidy(title)));
}

