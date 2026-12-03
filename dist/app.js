import {roles, exampleText, companies} from './catalog.js';
import {analyze,matchCompanies} from './matcher.js';
import {readResume} from './readers.js';
import {buildContactPanel} from './contact-panel.js';
import {initCompanySearch} from './company-search.js';
const $=id=>document.getElementById(id);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>'<i aria-hidden="true" data-i="'+name+'"></i>';
function icons(root=document){root.querySelectorAll('i[data-i]').forEach(i=>{i.style.setProperty('--icon','url("./assets/'+i.dataset.i+'.svg")');i.setAttribute('aria-hidden','true');});}
const chips=skills=>skills.map(s=>'<span class="chip">'+escape(s)+'</span>').join('');
const example=analyze(exampleText);
let profile=example,role='data',sample=true,currentName='',matched=[],revision=0;
let contactSearch;
function show(title,markup){
  contactSearch?.abort();
  $('dialogTitle').textContent=title;$('dialogBody').innerHTML=markup;icons($('dialogBody'));
  if(!$('dialog').open)$('dialog').showModal();
}
$('close').onclick=()=>$('dialog').close();
$('dialog').addEventListener('close',()=>{if(!$('dialog').open)contactSearch?.abort();});
$('dialog').addEventListener('click',e=>{if(e.target!==$('dialog'))return;const r=$('dialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('dialog').close();});
function render(){
  $('uploadArea').hidden=!sample;$('showSample').hidden=!sample;
  $('profile').innerHTML=sample?'':'<div class="contextname">'+icon('file-text')+escape(currentName)+'</div><div class="profiletitle">Skills identified</div><div class="chips">'+(chips(profile.skills)||'<span class="readonly">No recognized skills in this directory.</span>')+'</div><div class="profiletitle">Experience from your résumé</div>'+(profile.experience.length?'<ul class="profilelist">'+profile.experience.map(s=>'<li>'+escape(short(s,220))+'</li>').join('')+'</ul>':'<p class="readonly">No clear experience statement found.</p>')+'<div class="actions"><button class="link" id="replace">Replace file</button><button class="link" id="editText">Paste text</button><button class="link" id="clear">Clear</button></div>';
  if(!sample){$('replace').onclick=()=>$('file').click();$('editText').onclick=openPaste;$('clear').onclick=()=>{revision++;sample=true;profile=example;role='data';currentName='';$('status').textContent='';render();};}
  const options=sample?['data','software','design']:profile.likely.map(x=>x.id);
  const option=id=>'<option value="'+id+'">'+escape(roles[id][0])+'</option>';
  const others=Object.keys(roles).filter(id=>!options.includes(id));
  $('role').innerHTML=(!role?'<option value="">Choose a role</option>':'')+(sample?'<optgroup label="Sample profiles">'+options.map(option).join('')+'</optgroup>':(options.length?'<optgroup label="Suggested from your résumé">'+options.map(option).join('')+'</optgroup>':'')+'<optgroup label="Other directory roles">'+others.map(option).join('')+'</optgroup>');
  $('role').value=role;
  $('matchIntro').textContent=sample?'Explore sample matches, or add your résumé to see your own.':profile.likely.length>1?'Several roles fit your résumé. Choose a focus to see relevant companies.':role?'Select a company to see its recruiting contacts and sources.':'No clear role match in this directory. Choose a role to explore it.';
  matched=role?matchCompanies(profile,role):[];
  $('count').textContent=matched.length+' '+(matched.length===1?'company':'companies');
  $('results').innerHTML=matched.length?matched.map(({company:c,overlap,explanation},i)=>'<article class="company"><div class="companytop"><div class="monogram" aria-hidden="true" style="--color:'+c.color+'">'+c.mark+'</div><div><h3>'+escape(c.name)+'</h3><div class="meta">'+escape(c.industry)+'</div></div><span class="matchtype">'+(overlap.length?'Skill match':'Role match')+'</span></div><p>'+escape(explanation)+'</p><div class="cardfoot"><div class="chips">'+chips(overlap.length?overlap.slice(0,3):[roles[role][0]])+'</div><button class="contactbtn" data-company="'+i+'" aria-label="View contacts at '+escape(c.name)+'">'+icon('users')+'View contacts</button></div></article>').join(''):'<div class="empty"><h3>Choose a role to explore</h3><p>The directory covers '+Object.keys(roles).length+' role families. Select one above or add a résumé with more detail about your projects and experience.</p></div>';
  icons();
}
function short(s,n){return s.length>n?s.slice(0,n-1)+'…':s;}
const samples={data:exampleText,software:'Software engineer intern\nBuilt React applications with Node.js APIs and JavaScript.\nMaintained Java services for a college project.',design:'Product designer intern\nConducted user research and created wireframes in Figma.\nBuilt prototypes and design systems for a student app.'};
$('role').onchange=()=>{role=$('role').value;if(sample)profile=analyze(samples[role]);render();};
$('showSample').onclick=()=>show('Sample résumé','<p>These company matches use the following example. Add your own résumé for a personal match.</p><blockquote class="quote sampletext">'+escape(samples[role])+'</blockquote>');
function sourceLink(url,text){return '<a class="source" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+icon('external-link')+escape(text)+'</a>';}
const searchContacts=buildContactPanel({escape,icon,icons,sourceLink});
function showContacts(index){
  const {company:c,explanation,evidence}=matched[index];
  const contacts='<div class="modalgroup contact-group"><h3>People to contact</h3><div id="contactResults"></div></div>';
  const reason='<div class="modalgroup"><h3>Why this company fits</h3><p>'+escape(explanation)+'</p>'+
    (evidence?'<div class="kind">'+(sample?'From the sample résumé':'From your résumé')+'</div><blockquote class="quote">'+escape(short(evidence,250))+'</blockquote>':'')+
    sourceLink(c.source,'Company career source')+'</div>';
  show(c.name,'<div class="meta">'+escape(c.industry)+' · '+escape(c.location)+'</div>'+contacts+reason);
  contactSearch=new AbortController();
  searchContacts($('contactResults'),c,role,contactSearch.signal);
}
$('results').onclick=e=>{const b=e.target.closest('[data-company]');if(b)showContacts(Number(b.dataset.company));};
$('guide').onclick=()=>show('How RecruitFlow works',[
  ['file-text','Add your résumé','Choose a text-based PDF, DOCX, or TXT file, or paste its text. Your document is read in this tab and clears when you refresh.'],
  ['compass','Choose a role','RecruitFlow finds skills and experience in your text and suggests role families. Companies are ranked by the number of relevant skills that overlap.'],
  ['contact','Find a person to contact','Explore '+companies.length+' employers. View contacts searches public company pages for up to five people with published work emails, starting with recruiters. Each address links to its source.']
].map(([i,h,p])=>'<div class="step"><span class="sectionicon">'+icon(i)+'</span><div><h3>'+h+'</h3><p>'+p+'</p></div></div>').join(''));
function apply(text,name){
  const next=analyze(text);
  profile=next;role=next.likely[0]?.id||'';sample=false;currentName=name;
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
  try{const text=await readResume(file);if(id===revision)apply(text,file.name);}
  catch(e){if(id===revision)$('status').textContent=(e.message?.match(/^(Please |This |Choose |There |This Word)/)?e.message:'This file could not be read. Choose another document or paste your résumé text.');}
  finally{$('file').value='';}
}
$('file').onchange=()=>upload($('file').files[0]);
const drop=$('drop');
for(const ev of ['dragenter','dragover','dragleave','drop'])drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.toggle('over',ev==='dragenter'||ev==='dragover');});
drop.addEventListener('drop',e=>upload(e.dataTransfer.files[0]));
render();
initCompanySearch({escape,icon,icons,sourceLink});

