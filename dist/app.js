import {roles, exampleText, companies} from './catalog.js';
import {analyze,matchCompanies} from './matcher.js';
import {readResume} from './readers.js';
const $=id=>document.getElementById(id);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>'<i aria-hidden="true" data-i="'+name+'"></i>';
function icons(root=document){root.querySelectorAll('i[data-i]').forEach(i=>{i.style.setProperty('--icon','url("./assets/'+i.dataset.i+'.svg")');i.setAttribute('aria-hidden','true');});}
const chips=skills=>skills.map(s=>'<span class="chip">'+escape(s)+'</span>').join('');
const example=analyze(exampleText);
let profile=example,role='data',sample=true,currentName='',matched=[],revision=0;
function show(title,markup){
  $('dialogTitle').textContent=title;$('dialogBody').innerHTML=markup;icons($('dialogBody'));
  if(!$('dialog').open)$('dialog').showModal();
}
$('close').onclick=()=>$('dialog').close();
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
function showContacts(index){
  const {company:c,explanation,evidence}=matched[index];
  let html='<div class="meta">'+escape(c.industry)+' · '+escape(c.location)+'</div><div class="modalgroup"><h3>Why this company fits</h3><p>'+escape(explanation)+'</p>'+(evidence?'<div class="kind">'+(sample?'From the sample résumé':'From your résumé')+'</div><blockquote class="quote">'+escape(short(evidence,250))+'</blockquote>':'')+sourceLink(c.source,'Company career source')+'</div><div class="modalgroup"><h3>Recruiting contacts</h3>';
  for(const [i,d] of c.contacts.entries()){
    html+='<section class="contactcard"><div class="kind">'+escape(d.kind)+'</div>'+(d.name?'<h4>'+escape(d.name)+'</h4><div class="meta">'+escape(d.role)+'</div>':'')+(d.email?'<div class="actions"><a class="email" href="mailto:'+escape(d.email)+'">'+escape(d.email)+'</a><button class="iconbtn" data-copy="'+i+'" aria-label="Copy '+escape(d.email)+'">'+icon('copy')+'</button></div>':'<p>No individual work email is listed in this source.</p>')+(d.note?'<p>'+escape(d.note)+'</p>':'')+sourceLink(d.source||c.source,'View contact source')+'</section>';
  }
  if(!c.contacts.length)html+='<p>No recruiting email is available from this company’s careers page.</p>';
  html+='</div><div class="meta" role="status" id="copied"></div>';
  show(c.name,html);
  $('dialogBody').querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{
    const addr=c.contacts[Number(b.dataset.copy)].email;
    try{await navigator.clipboard.writeText(addr);$('copied').textContent='Email address copied.';b.innerHTML=icon('check');icons(b);}
    catch{$('copied').textContent='Select the email address to copy it, or click it to open your email app.';}
  });
}
$('results').onclick=e=>{const b=e.target.closest('[data-company]');if(b)showContacts(Number(b.dataset.company));};
$('guide').onclick=()=>show('How Role Atlas works',[
  ['file-text','Add your résumé','Choose a text-based PDF, DOCX, or TXT file, or paste its text. Your document is read in this tab and clears when you refresh.'],
  ['compass','Choose a role','Role Atlas finds skills and experience in your text and suggests role families. Companies are ranked by the number of relevant skills that overlap.'],
  ['contact','Find a recruiting contact','Explore '+companies.length+' curated employers. Each contact links to its employer source. Click a published email to write your own message. Company matches indicate relevant work and do not confirm a vacancy.']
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

