import { parse } from 'parse5';

const recruiting = /\b(talent acquisition|talent partner|recruit(?:er|ing|ment)|human resources|people (?:&|and) culture|people officer|people operations|personalreferent|personalgewinnung|personalleitung|rekruttering|rekrytering|rekrutierung|HR)\b/i;
const titles = /\b(?:global |senior |lead |technical |campus |head of |director of |vp of |chief )?(?:talent acquisition(?: (?:specialist|partner|manager|lead|expert|consultant|advisor|coordinator|director|associate))?|(?:technical |corporate )?recruiter|recruit(?:ing|ment) (?:specialist|partner|manager|lead|consultant|advisor|coordinator|director)|human resources(?: (?:manager|business partner|director|specialist|coordinator))?|HR (?:business partner|manager|director|specialist|coordinator|executive|lead)|people (?:&|and) culture(?: (?:manager|partner|director|specialist|lead))?|people operations (?:manager|director|lead)|personalreferent(?:in)?|personalleitung)\b/gi;
const departmentTitle = /\b(?:chief [a-z]+ officer|co-founder|founder|(?:head|director|manager|lead|vice president) of [a-z][a-z &-]{2,35}|(?:senior |staff |principal |lead )?(?:software |data |cloud |machine learning |QA |frontend |backend |full.stack |platform )?(?:engineer|developer|analyst|designer|product manager|engineering manager|design lead|marketing manager|finance manager|creative director))\b/gi;
const namePattern = /(?:\p{Lu}[\p{L}\p{M}'’.-]{1,34})(?:\s+\p{Lu}[\p{L}\p{M}'’.-]{1,34}){1,4}/gu;
const emailPattern = /[\w.!%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const sharedLocal = /^(?:(?:h[._-]?r|careers?|karriere|jobs?|recruit(?:ing|ment)?|talent|internships?)[._-](?:[a-z]{2,3}|india|team|desk|recruitment|acquisition|careers?)|h[._-]?r|careers?|karriere|jobs?|recruit(?:ing|ment)?|talent|bewerbung|work[._-]?with[._-]?us|internships?|intern|people[._-]?ops)$/i;
const otherInbox = /^(?:contact|info|office|hello|admin|sales|support|service|privacy|press|media|marketing|advertis(?:ing|ements)|billing|finance|legal|editor(?:ial)?|newsletter|postmaster|webmaster|enquir(?:y|ies)|inquir(?:y|ies)|customer[._-]?service|team|general|investors?|security)(?:[._-].+)?$/i;
const ignoredTags = new Set(['script','style','noscript','template','svg','head','button','nav','input','form']);
const blockTags = new Set(['div','section','article','li','p','h1','h2','h3','h4','h5','h6','br','td','tr','header','footer','address','aside','dt','dd']);
const tidy = text => text.replace(/\s+/g,' ').trim();
const normal = text => text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'');
const tokens = text => normal(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const label = (node, key) => node.attrs?.find(a=>a.name===key)?.value;
const personPage = /\/(?:[^/]+-)?(?:people|our-people|our-team|team|staff(?:-directory)?|employee(?:s|-directory)|directory|personnel|leadership|management|recruiters|executives|(?:our-)?authors?|contributors?|bios?|profiles?)(?:[/.]|$)/i;
const former = /\b(?:former(?:ly)? (?:employee|staff|member|engineer|director|manager|editor|recruiter|HR|talent acquisition|CEO|CTO|at|of|worked)|previously (?:worked|with|at)|no longer (?:works|with|at)|left the company)\b/i;
const emailAddress = new RegExp('^(?:'+emailPattern.source+')$','i');
const personalDomains=new Set(['gmail.com','googlemail.com','outlook.com','hotmail.com','live.com','yahoo.com','yahoo.co.in','icloud.com','me.com','proton.me','protonmail.com']);
const leadership = /\b(?:co-founder|founder|(?:executive |board )chair(?:person)?|chief [a-z ]{2,30} officer|CEO|CTO|CFO|COO|(?:senior |executive )?vice president(?:[, ]+(?:of )?[a-z][a-z& -]{2,38})?|(?:head|director|lead|manager) of [a-z][a-z& -]{2,44})\b/i;
const personTitle = new RegExp(titles.source+'|'+leadership.source+'|'+departmentTitle.source,'i');
const isName = value => value.length<=85 && /^(?:\p{Lu}[\p{L}\p{M}'’.-]{1,30})(?:\s+\p{Lu}[\p{L}\p{M}'’.-]{1,30}){1,4}$/u.test(value);
function mailtoAddress(node){
  const href=label(node,'href');
  if(!href||!/^mailto:/i.test(href))return '';
  try{return decodeURIComponent(href.slice(7).split('?')[0]);}catch{return '';}
}
function textOf(node,withAddresses=false) {
  if(node.nodeName==='#text')return node.value;
  if(ignoredTags.has(node.tagName))return '';
  const content=(node.childNodes??[]).map(child=>textOf(child,withAddresses)).join(blockTags.has(node.tagName)?' ':'');
  const address=withAddresses?mailtoAddress(node):'';
  return address?content+' '+address+' ':content;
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
       /\/(?:people|team|staff|leadership|management|recruiters|executives|employees|authors?|bios?|profiles?)\/[^/]+/i.test(url.pathname))return url.href;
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
  const nameNodes=[];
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
    if(ignoredTags.has(node.tagName)){
      if(node.tagName==='nav'){
        const pending=[...(node.childNodes??[])];
        while(pending.length){
          const child=pending.pop();
          const href=child.tagName==='a'&&label(child,'href');
          if(href&&!/^mailto:/i.test(href))links.push(href);
          pending.push(...(child.childNodes??[]));
        }
      }
      return;
    }
    if(/^h[1-5]$/.test(node.tagName??''))headings.push(node);
    if(/\b(?:author|staff|employee|member|person|contributor|profile)[-_]name\b/i.test(label(node,'class')??'')||
      label(node,'itemprop')==='name'||label(node,'rel')==='author'||['th','strong','b'].includes(node.tagName))nameNodes.push(node);
    if(node.nodeName==='#text'){chunks.push(node.value);return;}
    if(node.tagName==='iframe'){
      const src=label(node,'src');
      if(src)links.push(src);
    }
    if(node.tagName==='a') {
      const href=label(node,'href');
      const address=mailtoAddress(node);
      if(address)chunks.push(' '+address+' ');
      else if(href)links.push(href);
    }
    if(blockTags.has(node.tagName))chunks.push('\n');
    for(const child of node.childNodes??[])walk(child);
    if(blockTags.has(node.tagName))chunks.push('\n');
  }
  for(const child of doc.childNodes??[])walk(child);
  return {links,people,headings,nameNodes,text:normalizedEmails(chunks.join('').split('\n').map(tidy).filter(Boolean).join('\n'))};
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
function employerName(value){
  return tokens(value).filter(part=>!/^(?:inc|ltd|llc|plc|oyj|corporation|limited|corp|gmbh|ag|sa)$/.test(part)).join(' ');
}
function matchesEmployer(entity,companyName,domains){
  if(typeof entity==='string')return employerName(entity)===employerName(companyName);
  if(typeof entity?.name==='string'&&employerName(entity.name)===employerName(companyName))return true;
  try{
    const host=new URL(entity?.url??entity?.['@id']).hostname.replace(/^www\./,'');
    return domains.some(domain=>host===domain||host.endsWith('.'+domain));
  }catch{return false;}
}
function statesAffiliation(text,companyName){
  const employer=employerName(companyName);
  if(!employer)return false;
  const words=' '+tokens(text).join(' ')+' ';
  return ['at','for','of','with'].some(word=>words.includes(' '+word+' '+employer+' '));
}
function titleBesideAddress(text,name,offset){
  const start=name.index+name.value.length;
  if(start>=offset)return '';
  const phrase=text.slice(start,offset);
  if(!/^\s*[,–—|:()]/.test(phrase)||phrase.length>100)return '';
  const value=tidy(phrase.replace(/^[\s,–—|:()]+/,'').replace(/[\s,;|:()–—-]*(?:(?:by|via)\s+(?:e-?mail\s*)?(?:at\s*)?|(?:e-?mail|at)\s*)?[\s,;|:()–—-]*$/i,''));
  return /\b(?:recruiter|specialist|director|president|officer|owner|engineer|designer|founder|technician|analyst|consultant|manager|editor|partner|researcher|lead|coordinator|associate|accountant|representative|advisor|architect|developer|machinist|controller|head|chair)\b/i.test(value)&&
    !/[\n.!?@]|\b(?:contact|questions|information)\b/i.test(value)?value:'';
}
function supplierFields(scope){
  const attributes={
    role:/\b(?:job[-_]?title|position[-_]title|(?:staff|employee|member|person|author|profile)[-_](?:role|title|position))\b/i,
    department:/\b(?:department|org[-_]unit|division|(?:staff|employee|member|person|author|profile)[-_](?:department|division))\b/i,
  };
  const fields={role:'',department:''};
  function visit(node){
    for(const field of Object.keys(fields)){
      if(fields[field])continue;
      const prop=label(node,'itemprop')??'';
      const matched=field==='role'?prop==='jobTitle':prop==='department';
      if(matched||attributes[field].test(label(node,'class')??'')){
        const value=tidy(textOf(node)).replace(/^(?:department|division|job title|role|position):\s*/i,'');
        if(value.length<=100&&!value.includes('@'))fields[field]=value;
      }
    }
    for(const child of node.childNodes??[])visit(child);
  }
  visit(scope);
  return fields;
}
const staffCard=/\b(?:(?:staff|employee|team|member|person|profile|author|contributor)[-_](?:card|bio|profile|entry|item|details)|vcard|h-card)\b/i;
function scopedContacts(doc,pathname,companyName){
  const nameNodes=[...new Set([...doc.headings,...doc.nameNodes])].map(node=>{
    const name=tidy(textOf(node)).replace(/^by\s+/i,'');
    return {node,name};
  }).filter(({name})=>isName(name)&&!personTitle.test(name));
  const claimed=[];
  for(const {node,name} of nameNodes){
    let scope=node.parentNode;
    for(let level=0;scope&&level<5;level++,scope=scope.parentNode){
      const text=tidy(normalizedEmails(textOf(scope,true)));
      if(text.length>950||former.test(text)||/\b(?:guest author|external contributor|guest post)\b/i.test(text))break;
      const emails=[...new Set(text.match(emailPattern)??[])];
      if(!emails.length)continue;
      const structuredCard=staffCard.test(label(scope,'class')??'')||
        /schema\.org\/Person\b/i.test(label(scope,'itemtype')??'');
      const isDirectory=personPage.test(pathname);
      const authorOnBlog=/\/(?:blog|insights|news|articles?)(?:\/|$)/i.test(pathname);
      if(!structuredCard&&!isDirectory&&!statesAffiliation(text,companyName)&&!authorOnBlog)continue;
      const {role,department}=supplierFields(scope);
      const explicitRole=role||text.match(/\b(?:role|job title|position):\s*([^@;|]{2,60})(?=\s+(?:department|division|email):|[;|]|$)/i)?.[1]?.trim()||'';
      const explicitDepartment=department||text.match(/\b(?:department|division):\s*([^@;|]{2,60})(?=\s+(?:role|title|position|email):|[;|]|$)/i)?.[1]?.trim()||'';
      const title=explicitRole||text.slice(text.indexOf(name)+name.length).match(personTitle)?.[0]||'';
      const namedAddress=emails.find(email=>correspondingName(name,email.split('@')[0],0));
      const otherName=!namedAddress&&emails.some(email=>{
        const match=correspondingName(text,email.split('@')[0],0);
        return match&&match.value.toLowerCase()!==name.toLowerCase();
      });
      const tightlyGrouped=structuredCard||['tr','li','figcaption','address'].includes(scope.tagName)||
        isDirectory&&['article','section','div'].includes(scope.tagName);
      const aliasedAddress=emails.length===1&&tightlyGrouped&&!otherName&&
        !(text.includes('@')&&nameNodes.some(item=>item.name!==name&&text.includes(item.name)))?emails[0]:undefined;
      const email=namedAddress||aliasedAddress;
      if(!email)continue;
      claimed.push({name,email,title,department:explicitDepartment});
      break;
    }
  }
  return claimed;
}
export function scoreContact(contact, role){
  return (['Recruiting / HR','Recruiting contact','Recruiter work email'].includes(contact.kind)?100:0)+(relevantTitle(role,contact.role)?20:0);
}
export function readContacts(html,url,domains,role,{includeProfiles=false,companyName='',allDepartments=false,publishedJob=false}={}){
  const doc=documents(html);
  const {pathname}=new URL(url);
  const jobPage = publishedJob||/(?:^|\/)(?:job|jobs|careers|vacancies|positions)\/[^/]+/.test(pathname);
  const note=jobPage?'Published on a job listing. Check its instructions before contacting this person.':undefined;
  const named=new Map(),shared=new Map(),profiles=new Map();
  const excluded=new Set();
  if(allDepartments){
    for(const person of doc.people){
      const affiliation=[person.worksFor].flat().filter(Boolean);
      const address=person.email?.replace?.(/^mailto:/i,'')?.toLowerCase();
      if(address&&affiliation.length&&!affiliation.some(item=>matchesEmployer(item,companyName,domains)))excluded.add(address);
    }
  }
  function save(email,name,title='',affiliation=false,department='') {
    if(!isWorkEmail(email)||!name?.trim()||/\bexample\b/i.test(name))return;
    if(excluded.has(email.toLowerCase()))return;
    const local=email.split('@')[0];
    if(sharedLocal.test(local)||otherInbox.test(local))return;
    const kind=typeOf(title+' '+department);
    if(allDepartments ? !affiliation : !title.trim()||blockedPurpose.test(title)||!suitable(role,title))return;
    const key=email.toLowerCase();
    const previous=named.get(key);
    named.set(key,{email:key,name:tidy(name),role:tidy(title)||previous?.role,department:tidy(department)||previous?.department,kind,source:url,note});
  }
  function isWorkEmail(email){
    if(typeof email!=='string'||!emailAddress.test(email)||email.length>180)return false;
    const [local,domain]=email.toLowerCase().split('@');
    return domains.some(host=>domain===host||domain.endsWith('.'+host))&&!/^(?:example|test|noreply|no-reply|your[._-]?(?:name|email))$/i.test(local);
  }
  function saveRecruitingAddress(email,local,index){
    if(sharedLocal.test(local)||otherInbox.test(local)||excluded.has(email)||/\b(?:example|sample|test|yourname|youremail)\b/i.test(local))return;
    const start=Math.max(doc.text.lastIndexOf('\n',index-1)+1,index-200);
    const end=doc.text.indexOf('\n',index);
    const line=doc.text.slice(start,end<0?undefined:end);
    const offset=index-start;
    const recruitingUse=/\b(?:apply|applications?|job (?:inquir(?:y|ies)|enquir(?:y|ies)|questions?)|questions? about (?:this |the )?(?:role|position|recruitment)|recruit(?:er|ing|ment) (?:questions?|inquir(?:y|ies)|enquir(?:y|ies)|contact))\b/i;
    if(!recruitingUse.test(line)||!/\b(?:contact|e-?mail|reach out|write to|send)\b/i.test(line)||
       /\b(?:example|sample|candidate(?:'s)? email|privacy|personal use only|whistleblow(?:er|ing)|scam|fraud)\b/i.test(line)||former.test(line))return;
    const paired=line.slice(0,offset).match(/(?:\b(?:[Cc]ontact|[Rr]each out to|[Ee]mail|[Ww]rite to)\s+|\b(?:[Rr]ecruiter|[Rr]ecruiting contact|HR contact)\s*:\s*)([\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+){1,3})(?=\s*[,(:–—]|\s+(?:at|via)\s)/u)?.[1];
    const match=correspondingName(line,local,offset);
    const name=match&&Math.abs(match.index-offset)<=135?match.value:paired;
    if(!name||personTitle.test(name)||recruiting.test(name)||/\b(?:team|department|careers|company|office)\b/i.test(name)||!isName(name))return;
    const title=line.match(personTitle)?.[0];
    if(!jobPage&&!recruiting.test(line)&&!/\/(?:careers?|jobs?|vacanc)/i.test(pathname))return;
    named.set(email,{email,name,role:title,kind:'Recruiting / HR',emailType:'personal-recruiting',source:url,
      note:'This address was published for job inquiries or applications.'});
  }
  function saveProfile(name,title,profile) {
    if(!includeProfiles||!isName(name)||!suitable(role,title)||blockedPurpose.test(title))return;
    const key=name.toLowerCase();
    if(!profiles.has(key)||profile)profiles.set(key,{name,role:title,kind:typeOf(title),source:url,profile});
  }
  for(const person of doc.people) {
    const address=person.email?.replace?.(/^mailto:/i,'');
    const title=typeof person.jobTitle==='string'?person.jobTitle:'';
    if(typeof person.name!=='string'||!relevantSource(person.name,title,doc.text)||(!allDepartments&&!title))continue;
    const worksFor=Array.isArray(person.worksFor)?person.worksFor:[person.worksFor];
    const affiliation=companyName&&worksFor.some(e=>matchesEmployer(e,companyName,domains));
    if(!includeProfiles||affiliation||personPage.test(pathname)){
      const department=person.department?.name??(typeof person.department==='string'?person.department:'');
      if(!allDepartments||address&&doc.text.toLowerCase().includes(address.toLowerCase())&&(affiliation||!worksFor.some(Boolean))){
        save(address,person.name,title,affiliation||personPage.test(pathname),typeof department==='string'?department:'');
      }
      const related=(Array.isArray(person.sameAs)?person.sameAs:[person.sameAs]).map(href=>href&&publicProfile(href,url)).find(Boolean);
      if(title)saveProfile(tidy(person.name),tidy(title),related);
    }
  }
  if(allDepartments) {
    for(const person of scopedContacts(doc,pathname,companyName)){
      save(person.email,person.name,person.title,true,person.department);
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
    if(named.has(email))continue;
    const [local,domain]=email.split('@');
    if(!isWorkEmail(email)){
      if(emailAddress.test(email)&&email.length<=180&&personalDomains.has(domain))saveRecruitingAddress(email,local,hit.index);
      continue;
    }
    const start=Math.max(0,hit.index-220), offset=hit.index-start;
    const around=doc.text.slice(start,hit.index+email.length+150);
    if(sharedLocal.test(local)){
      const lineStart=doc.text.lastIndexOf('\n',hit.index-1)+1;
      const nextLine=doc.text.indexOf('\n',hit.index);
      const near=doc.text.slice(Math.max(lineStart,hit.index-100),nextLine<0?undefined:nextLine);
      if(!blockedPurpose.test(near)&&(allDepartments||/career|job|bewerbung|vacanc/i.test(pathname)||recruiting.test(near))) {
        shared.set(email,{email,kind:'Shared recruiting inbox',source:url,note});
      }
      continue;
    }
    const name=correspondingName(around,local,offset);
    if(!name||Math.abs(name.index-offset)>155)continue;
    const possibleTitles=[...around.matchAll(titles),...around.matchAll(departmentTitle)];
    const nearName=possibleTitles.filter(t=>Math.abs(t.index-name.index)<=80&&Math.abs(t.index-offset)<=125);
    const title=nearest(nearName,name.index);
    if(allDepartments){
      const first=Math.min(name.index,offset);
      const last=Math.max(name.index+name.value.length,offset+email.length);
      const previousLine=around.lastIndexOf('\n',first-1)+1;
      const nextLine=around.indexOf('\n',last);
      const evidence=around.slice(Math.max(previousLine,first-140),nextLine<0?undefined:nextLine);
      if(!former.test(evidence)&&!/\b(?:guest (?:author|post)|external contributor)\b/i.test(evidence)){
        const onRecruitingPage=/\/(?:job|jobs|careers|vacancies|positions)\b/i.test(pathname)||/^careers?\./i.test(new URL(url).hostname);
        const affiliation=personPage.test(pathname)||statesAffiliation(evidence,companyName)||onRecruitingPage||publishedJob||
          Math.abs(name.index-offset)<=65;
        if(affiliation)save(email,name.value,titleBesideAddress(around,name,offset)||title?.[0]||'',true);
      }
    }else if(title&&!blockedPurpose.test(around.slice(Math.max(0,Math.min(name.index,title.index)-30),offset+email.length+8))){
      save(email,name.value,title[0]);
    }
  }
  return {links:doc.links,named:[...named.values()],shared:[...shared.values()],profiles:[...profiles.values()]};
}
function relevantSource(name,title,text) {
  const visible=normal(tidy(text));
  return visible.includes(normal(tidy(name)))&&visible.includes(normal(tidy(title)));
}

