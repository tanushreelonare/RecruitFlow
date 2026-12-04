import {roles} from './catalog.js';
import {analyze,matchCompanies,scoreEvidence,discoveryTerms,employerName} from './matcher.js';
import {readResume} from './readers.js';
import {buildContactPanel} from './contact-panel.js';
import {initCompanySearch} from './company-search.js';
import {createOutreach} from './outreach.js';
const $=id=>document.getElementById(id);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>'<i aria-hidden="true" data-i="'+name+'"></i>';
function icons(root=document){root.querySelectorAll('i[data-i]').forEach(i=>{i.style.setProperty('--icon','url("./assets/'+i.dataset.i+'.svg")');i.setAttribute('aria-hidden','true');});}
const chips=skills=>skills.map(s=>'<span class="chip">'+escape(s)+'</span>').join('');
let profile=null,role='',currentName='',matched=[],revision=0;
let resumeFile=null;
let contactSearch;
let discoveryRequest;
let webCompanies=[];
function show(title,markup){
  contactSearch?.abort();
  $('dialogTitle').textContent=title;$('dialogBody').innerHTML=markup;icons($('dialogBody'));
  if(!$('dialog').open)$('dialog').showModal();
}
$('close').onclick=()=>$('dialog').close();
$('dialog').addEventListener('close',()=>{if(!$('dialog').open)contactSearch?.abort();});
$('dialog').addEventListener('click',e=>{if(e.target!==$('dialog'))return;const r=$('dialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('dialog').close();});
function render(){
  $('uploadArea').hidden=Boolean(profile);
  $('matches').hidden=!profile;
  if(!profile){
    discoveryRequest?.abort();
    webCompanies=[];
    matched=[];
    $('profile').replaceChildren();
    $('results').replaceChildren();
    companySearch.refreshCompatibility();
    icons();
    return;
  }
  $('profile').innerHTML='<div class="contextname">'+icon('file-text')+escape(currentName)+'</div><div class="profiletitle">Skills and fields identified</div><div class="chips">'+(chips([...new Set([...profile.skills,...profile.areas])])||'<span class="readonly">No recognized skills or industry terms in this directory.</span>')+'</div><div class="profiletitle">Experience from your résumé</div>'+(profile.experience.length?'<ul class="profilelist">'+profile.experience.map(s=>'<li>'+escape(short(s,220))+'</li>').join('')+'</ul>':'<p class="readonly">No clear experience statement found.</p>')+'<div class="actions"><button class="link" id="replace">Replace file</button><button class="link" id="editText">Paste text</button><button class="link" id="clear">Clear</button></div>';
  $('replace').onclick=()=>$('file').click();
  $('editText').onclick=openPaste;
  $('clear').onclick=()=>{
    revision++;
    profile=null;
    resumeFile=null;
    role='';
    currentName='';
    $('status').textContent='';
    render();
    $('browse').focus();
  };
  const options=profile.likely.map(x=>x.id);
  const option=id=>'<option value="'+id+'">'+escape(roles[id][0])+'</option>';
  const others=Object.keys(roles).filter(id=>!options.includes(id));
  $('role').innerHTML=(!role?'<option value="">Choose a role</option>':'')+
    (options.length?'<optgroup label="Suggested from your résumé">'+options.map(option).join('')+'</optgroup>':'')+
    '<optgroup label="Other directory roles">'+others.map(option).join('')+'</optgroup>';
  $('role').value=role;
  discoverMatches();
  companySearch.refreshCompatibility();
  icons();
}
function renderMatches(){
  matched=matchCompanies(profile,role,webCompanies);
  $('count').textContent=matched.length>10?'Top 10 of '+matched.length:matched.length+' '+(matched.length===1?'company':'companies');
  $('results').innerHTML=matched.slice(0,10).map((fit,index)=>{
    const {company,score,overlap,explanation,practice}=fit;
    const subtitle=company.webDiscovered?'Found via LangSearch':company.industry || company.location || 'Company overview';
    return '<article class="company"><div class="companytop"><span class="rank-number" aria-label="Rank '+(index+1)+'">#'+(index+1)+'</span>'+
      '<div class="rank-title"><h3>'+escape(company.name)+'</h3><div class="meta">'+escape(subtitle)+'</div></div>'+
      '<span class="matchtype">'+(score===null?'Unscored':score+'% match')+'</span></div>'+
      '<p>'+escape(explanation)+'</p>'+(score===null?'':'<div class="meta">'+scoreEvidence(fit)+'</div>')+
      '<div class="cardfoot"><div class="chips">'+chips(overlap.slice(0,3))+'</div>'+
      '<button class="contactbtn" data-company="'+index+'" aria-label="Find contacts at '+escape(company.name)+'">'+icon('users')+(company.webDiscovered?'Find contacts':'View contacts')+'</button></div>'+
      (company.webDiscovered?'<details class="web-evidence"><summary>Recruiting sources ('+company.sources.length+')</summary>'+
        company.sources.map(source=>'<p>'+sourceLink(source.url,source.label)+(source.excerpt?'<br>'+escape(short(source.excerpt,260)):'')+'</p>').join('')+'</details>':'')+'</article>';
  }).join('') || '<div class="empty"><h3>No matching company evidence yet</h3><p>Try a role focus above or add details about your skills, projects, and industry experience.</p></div>';
  icons($('results'));
}
async function discoverMatches(){
  discoveryRequest?.abort();
  webCompanies=[];
  renderMatches();
  $('discoveryStatus').hidden=false;
  $('retryDiscovery').hidden=true;
  const terms=discoveryTerms(profile,role);
  const message=$('discoveryMessage');
  if(!role&&!terms.length){
    message.textContent='Choose a role or add skills to search for more employers.';
    return;
  }
  const controller=new AbortController();
  discoveryRequest=controller;
  const params=new URLSearchParams({role});
  for(const term of terms)params.append('term',term);
  message.textContent='Showing directory matches while LangSearch checks employer recruiting pages…';
  let status='unavailable';
  try{
    const response=await fetch('./api/employer-discovery?'+params,{signal:controller.signal});
    if(response.ok){
      const result=await response.json();
      if(controller.signal.aborted)return;
      status=result.status;
      webCompanies=result.companies;
      renderMatches();
      companySearch.refreshCompatibility();
    }
  }catch{}
  if(controller.signal.aborted)return;
  const count=matched.filter(match=>match.company.webDiscovered).length;
  const report=count?'Ranked '+count+' additional web '+(count===1?'employer':'employers')+' alongside directory matches.':'No additional employers with matching evidence were found.';
  message.textContent=status==='searched'?report:status==='partial'?'Some web sources were unavailable. '+report:
    status==='unconfigured'?'Showing directory matches. Configure the LangSearch API key to include web employers.':
    'LangSearch is unavailable. Showing directory matches.';
  $('retryDiscovery').hidden=status==='searched';
}
$('retryDiscovery').onclick=discoverMatches;
function short(s,n){return s.length>n?s.slice(0,n-1)+'…':s;}
$('role').onchange=()=>{role=$('role').value;render();};
function sourceLink(url,text){return '<a class="source" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+icon('external-link')+escape(text)+'</a>';}
const reach=createOutreach({getResume:()=>profile?{profile,role,file:resumeFile}:null,show,escape});
const searchContacts=buildContactPanel({escape,icon,icons,sourceLink,reach});
function showContacts(index){
  const {company:c,explanation,overlap,practice}=matched[index];
  if(c.webDiscovered){companySearch.searchForEmployer(c);return;}
  const evidence=profile.lines.find(line=>overlap.some(term=>line.toLowerCase().includes(term.toLowerCase())));
  const contacts='<div class="modalgroup contact-group"><h3>People to contact</h3><div id="contactResults"></div></div>';
  const reason='<div class="modalgroup"><h3>Match evidence</h3><p>'+escape(explanation)+'</p>'+
    (practice?'<p>Team focus · '+escape(practice.work)+'</p>':'')+
    (evidence?'<div class="kind">From your résumé</div><blockquote class="quote">'+escape(short(evidence,250))+'</blockquote>':'')+
    sourceLink(c.source || c.sources[0].url,practice?'Company career source':'Company overview source')+'</div>';
  show(c.name,'<div class="meta">'+escape([c.industry,c.location].filter(Boolean).join(' · '))+'</div>'+contacts+reason);
  contactSearch=new AbortController();
  if(practice)searchContacts($('contactResults'),c,role,contactSearch.signal);
  else companySearch.lookupContacts(c,$('contactResults'),contactSearch.signal);
}
$('results').onclick=e=>{const b=e.target.closest('[data-company]');if(b)showContacts(Number(b.dataset.company));};
$('guide').onclick=()=>show('How RecruitFlow works',[
  ['file-text','Add your résumé','Choose a text-based PDF, DOCX, or TXT file, or paste its text. Your document is read in this tab and clears when you refresh.'],
  ['compass','Compare company matches','RecruitFlow compares recognized résumé terms with a company’s documented skills for your role, its business overview, or employer recruiting pages found by LangSearch. The percentage counts shared terms twice and divides by the total terms on both sides. More shared terms break ties. The top ten reflect the sources found. Recruiting pages may describe past roles.'],
  ['contact','Find a person to contact','Open a company to see available recruiting contacts and their sources. Search by company also shows compatibility with the résumé currently in this tab.']
].map(([i,h,p])=>'<div class="step"><span class="sectionicon">'+icon(i)+'</span><div><h3>'+h+'</h3><p>'+p+'</p></div></div>').join(''));
function apply(text,name,file){
  const next=analyze(text);
  resumeFile=file ?? new File([text],'Resume.txt',{type:'text/plain'});
  profile=next;role=next.likely[0]?.id||'';currentName=name;
  $('status').textContent='';render();
}
function openPaste(){
  revision++;$('status').textContent='';
  show('Paste your résumé','<form id="pasteForm"><label for="raw">Résumé text</label><textarea id="raw" required maxlength="250000" placeholder="Paste your skills, projects, education, and work experience…"></textarea><p class="formerr" id="pasteError" role="alert"></p><button class="primary" type="submit">'+icon('scan-line')+'Find company matches</button></form>');
  $('raw').focus();$('pasteForm').onsubmit=e=>{e.preventDefault();try{apply($('raw').value,'Pasted résumé');$('dialog').close();}catch(error){$('pasteError').textContent=error.message;}};
}
$('paste').onclick=openPaste;$('browse').onclick=()=>$('file').click();
async function upload(file){
  if(!file)return;
  const id=++revision;$('status').textContent='Reading your résumé…';
  try{const text=await readResume(file);if(id===revision)apply(text,file.name,file);}
  catch(e){if(id===revision)$('status').textContent=(e.message?.match(/^(Please |This |Choose |There |This Word)/)?e.message:'This file could not be read. Choose another document or paste your résumé text.');}
  finally{$('file').value='';}
}
$('file').onchange=()=>upload($('file').files[0]);
const drop=$('drop');
for(const ev of ['dragenter','dragover','dragleave','drop'])drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.toggle('over',ev==='dragenter'||ev==='dragover');});
drop.addEventListener('drop',e=>upload(e.dataTransfer.files[0]));
const companySearch=initCompanySearch({escape,icon,icons,sourceLink,reach,getResume:()=>profile?{profile,role}:null,
  getWebMatch:name=>matched.find(match=>match.company.webDiscovered&&employerName(match.company.name)===employerName(name))?.company});
render();

