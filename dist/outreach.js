import {roles} from './catalog.js';
import {analyze,scoreCompany} from './matcher.js';
import {readResume} from './readers.js';

export function outreachDraft(company,contact,resume) {
  const focus=roles[resume?.role]?.[0];
  const greeting=contact.name?'Hi '+contact.name+',':'Hello '+company.name+' team,';
  const opportunity=focus?focus+' opportunities':'opportunities on your team';
  const profile=resume?.profile;
  const shared=profile?scoreCompany(profile,resume.role,company).overlap:[];
  const skills=(shared.length?shared:profile?.skills || []).slice(0,3);
  const paragraphs=[greeting,"I’m reaching out to ask about "+opportunity+' at '+company.name+'.'];
  if(skills.length)paragraphs.push('My background includes '+new Intl.ListFormat('en',{type:'conjunction'}).format(skills)+'.');
  paragraphs.push('Would you be open to reviewing my résumé or pointing me to the person who handles recruiting for this work?', 'Thank you for your time.');
  return {to:contact.email,subject:(focus?focus+' opportunities':'Career opportunities')+' at '+company.name,body:paragraphs.join('\n\n')};
}
export function gmailComposeUrl(draft) {
  return 'https://mail.google.com/mail/?'+new URLSearchParams({view:'cm',fs:'1',to:draft.to,su:draft.subject,body:draft.body});
}

export function createOutreach({getResume,show,escape}) {
  let pending=false;
  return function reach(company,contact) {
    if(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(contact.email)){
      show('Check the email address','<p>The contact source needs to provide one valid email address for this draft.</p>');return;
    }
    if(pending){show('Gmail draft in progress','<p>Check the Gmail tab. RecruitFlow is still preparing the attachment.</p>');return;}
    let resume=getResume();
    let file=resume?.file;
    const installed=document.documentElement.dataset.recruitflowGmail==='1';
    function openWithFile(){
      if(pending||!file)return;
      pending=true;
      const id=crypto.randomUUID();
      const draft=outreachDraft(company,contact,resume);
      show('Opening Gmail','<p role="status" id="outreachStatus">Preparing a draft to '+escape(draft.to)+' with '+escape(file.name)+' attached…</p>');
      const status=document.getElementById('outreachStatus');
      const finish=message=>{
        window.removeEventListener('message',receive);
        clearTimeout(timer);
        pending=false;
        status.textContent=message;
      };
      const receive=event=>{
        if(event.source===window && event.origin===location.origin && event.data?.type==='recruitflow:result' && event.data.id===id){
          finish(event.data.message || 'Check the draft and attachment in Gmail.');
        }
      };
      const timer=setTimeout(()=>finish('Check Gmail for the draft. If your résumé is missing, attach it using the paperclip.'),180000);
      window.addEventListener('message',receive);
      window.postMessage({type:'recruitflow:compose',id,draft,file},location.origin);
    }
    if(installed && file){openWithFile();return;}
    const draft=outreachDraft(company,contact,resume);
    show('Reach '+(contact.name || company.name),'<p class="meta">To '+escape(contact.email)+'</p>'+
      '<h3>'+escape(draft.subject)+'</h3><p class="outreach-body">'+escape(draft.body)+'</p>'+
      (installed?'<label for="outreachFile">Choose your résumé to attach</label><input type="file" id="outreachFile" accept=".pdf,.docx,.txt"><p id="outreachFileStatus" role="status"></p>'+
        '<button class="primary" id="openOutreach" data-reach="'+escape(contact.email)+'" disabled>Open draft in Gmail</button>':
        '<h3>Attach your résumé automatically</h3><p>Install the RecruitFlow Gmail extension once in Chrome or Edge.</p>'+
        '<ol><li><a class="source" href="./assets/recruitflow-gmail.zip" download>Download the extension</a> and extract the ZIP.</li>'+
        '<li>Open <code>chrome://extensions</code> or <code>edge://extensions</code>. Enable Developer mode, choose <strong>Load unpacked</strong>, and select the extracted folder containing <code>manifest.json</code>.</li>'+
        '<li>Refresh RecruitFlow, upload your résumé, and click <strong>Reach them</strong>.</li></ol>')+
      '<p><a class="source" id="manualGmail" target="_blank" rel="noopener noreferrer" href="'+escape(gmailComposeUrl(draft))+'">Open Gmail and attach manually</a></p>');
    if(!installed)return;
    const picker=document.getElementById('outreachFile'), button=document.getElementById('openOutreach');
    const status=document.getElementById('outreachFileStatus');
    picker.onchange=async()=>{
      const chosen=picker.files[0];
      file=null;
      button.disabled=true;
      if(!chosen || !chosen.size || chosen.size>10*1024*1024 || !/\.(pdf|docx|txt)$/i.test(chosen.name)){
        status.textContent='Choose a PDF, DOCX, or TXT résumé up to 10 MB.';return;
      }
      let profile;
      try{profile=analyze(await readResume(chosen));}catch{}
      if(picker.files[0]!==chosen)return;
      if(profile)resume={profile,role:profile.likely[0]?.id || ''};
      file=chosen;
      const updated=outreachDraft(company,contact,resume);
      document.querySelector('.outreach-body').textContent=updated.body;
      document.querySelector('.outreach-body').previousElementSibling.textContent=updated.subject;
      document.getElementById('manualGmail').href=gmailComposeUrl(updated);
      status.textContent='Attachment: '+file.name;
      button.disabled=false;
    };
    button.onclick=openWithFile;
  };
}
