const fallback = company => ({
  people: company.contacts.filter(c=>c.email&&c.name),
  shared: company.contacts.filter(c=>c.email&&!c.name),
  listed: company.contacts.filter(c=>c.name&&!c.email),
});
export function contactRows({escape,icon,icons,sourceLink,reach}) {
  function card(contact,defaultSource) {
    const source=contact.source||defaultSource;
    return '<section class="contactcard"><div class="kind">'+escape(contact.kind)+'</div>'+
      (contact.name?'<h4>'+escape(contact.name)+'</h4>':'')+
      (contact.role||contact.department?'<div class="meta">'+escape([contact.role,contact.department].filter(Boolean).join(' · '))+'</div>':'')+
      (contact.emailType==='personal-recruiting'?'<div class="meta">Personal-domain email for recruiting</div>':'')+
      (contact.email?'<div class="actions"><a class="email" href="mailto:'+escape(contact.email)+'">'+escape(contact.email)+'</a><button class="iconbtn" data-copy="'+escape(contact.email)+'" aria-label="Copy '+escape(contact.email)+'">'+icon('copy')+'</button>'+
        '<button type="button" class="reach-btn" data-reach="'+escape(contact.email)+'" data-name="'+escape(contact.name || '')+'">'+icon('mail')+'Reach them</button></div>':'<p class="address-unavailable">No published work email</p>')+
      (contact.note?'<p>'+escape(contact.note)+'</p>':'')+
      '<div class="contact-source-links">'+(source?sourceLink(source,contact.sourceLabel||'View contact source'):'')+
      (contact.profile?sourceLink(contact.profile,'View professional profile'):'')+'</div></section>';
  }
  function bind(target,company) {
    icons(target);
    for(const button of target.querySelectorAll('[data-reach]')){
      button.onclick=()=>reach(company,{email:button.dataset.reach,name:button.dataset.name});
    }
    for(const button of target.querySelectorAll('[data-copy]')){
      button.onclick=async()=>{
        const message=target.querySelector('[data-contact-message]');
        try {
          await navigator.clipboard.writeText(button.dataset.copy);
          message.textContent='Email address copied.';
          button.innerHTML=icon('check');icons(button);
        }catch{message.textContent='Select the address to copy it, or click it to open your email app.';}
      };
    }
  }
  return {card,bind};
}
export function buildContactPanel(helpers) {
  const {sourceLink}=helpers;
  const rows=contactRows(helpers);
  function render(target,company,result,state){
    const {people,shared,listed}=result;
    const status = {
      loading:'Searching public careers, recruiting, and team pages…',
      error:'Live search is temporarily unavailable. You can still use the contact details on file below.',
      done:result.checked
        ? (people.length+' named '+(people.length===1?'contact':'contacts')+' · '+result.checked+' public '+(result.checked===1?'page':'pages')+' checked')
        : 'The public pages could not be read. Showing the contact details on file.',
    }[state];
    const card=contact=>rows.card(contact,company.source);
    target.setAttribute('aria-busy',state==='loading'?'true':'false');
    target.innerHTML='<div class="contact-search"><div role="status">'+status+'</div>'+
      (state!=='loading'?'<button class="link" data-contact-retry>Search again</button>':'')+'</div>'+
      (state==='done'&&result.indexSearched===false?'<p>The web index was unavailable. Company pages were searched directly.</p>':'')+
      (people.length?people.map(card).join(''):state==='done'&&result.checked?'<p>No named contacts with a published email were found in the pages checked.</p>':'')+
      (listed.length?'<h4 class="contact-subhead">Recruiters listed without a direct email</h4>'+listed.map(card).join(''):'')+
      (shared.length?'<h4 class="contact-subhead">Shared inboxes</h4>'+shared.map(card).join(''):'')+
      (state!=='loading'&&!people.length&&!shared.length&&!listed.length?sourceLink(company.source,'Visit company careers page'):'')+
      '<div class="meta" role="status" data-contact-message></div>';
    rows.bind(target,company);
  }
  return function search(target,company,role,signal){
    const stored=fallback(company);
    async function load(refresh=false){
      render(target,company,stored,'loading');
      try {
        const query=new URLSearchParams({company:company.name,role});
        if(refresh)query.set('refresh','1');
        const res=await fetch('./api/contacts?'+query,{signal});
        if(!res.ok)throw new Error('Contact search failed');
        const result=await res.json();
        if(!signal.aborted)render(target,company,result,'done');
      }catch{
        if(!signal.aborted)render(target,company,stored,'error');
      }
      const retry=target.querySelector('[data-contact-retry]');
      if(retry)retry.onclick=()=>load(true);
    }
    void load();
  };
}

