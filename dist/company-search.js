import {roles} from './catalog.js';
import {contactRows} from './contact-panel.js';

export function initCompanySearch(helpers) {
  const {icon,icons,escape,sourceLink}=helpers;
  const byId=id=>document.getElementById(id);
  const modes=[byId('resumeMode'),byId('companyMode')];
  const views=[byId('resumeWorkspace'),byId('companyWorkspace')];
  const form=byId('companySearchForm');
  const query=byId('companyQuery');
  const department=byId('companyDepartment');
  const status=byId('companyStatus');
  const matches=byId('companyMatches');
  const details=byId('companyDetails');
  const rows=contactRows(helpers);
  let searchRequest,contactRequest,selection;
  for(const [index,button] of modes.entries()){
    button.onclick=()=>{
      for(const [i,mode] of modes.entries()){
        mode.setAttribute('aria-pressed',String(i===index));
        views[i].hidden=i!==index;
      }
      if(index===1)query.focus();
    };
  }
  for(const [value,[label]] of Object.entries(roles))department.add(new Option(label,value));

  const hostname=url=>new URL(url).hostname.replace(/^www\./,'');
  async function request(path,params,signal) {
    const response=await fetch('./api/'+path+'?'+new URLSearchParams(params),{signal});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'The lookup is temporarily unavailable.');
    return data;
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    searchRequest?.abort();
    contactRequest?.abort();
    selection=undefined;
    const controller=new AbortController();
    searchRequest=controller;
    matches.hidden=true;
    details.hidden=true;
    status.textContent='Looking up companies…';
    try {
      const result=await request('companies',{q:query.value.trim()},controller.signal);
      if(controller.signal.aborted)return;
      if(!result.matches.length){
        status.textContent=result.partial?'Some company sources are unavailable. Try again or search using the full company name.':'No matching company found. Try the full company name.';
        return;
      }
      if(result.matches.length===1){
        status.textContent='';
        select(result.matches[0]);
        return;
      }
      status.textContent=result.partial?'Some company sources are unavailable. Choose from the matches found.':'';
      matches.hidden=false;
      matches.innerHTML='<div class="lookup-heading"><h2>Which company are you looking for?</h2><span>'+
        result.matches.length+' matches</span></div><div class="choice-grid">'+result.matches.map((company,index)=>
          '<article class="panel choice"><h3>'+escape(company.name)+'</h3><div class="meta">'+escape(company.industry||'')+'</div>'+
          (company.website?sourceLink(company.website,hostname(company.website)):'<div class="meta choice-domain">Official website unavailable</div>')+
          '<p>'+escape(short(company.description,230))+'</p><button class="link" data-company-choice="'+index+'">View '+escape(company.name)+'</button></article>'
        ).join('')+'</div>';
      for(const button of matches.querySelectorAll('[data-company-choice]')){
        button.onclick=()=>select(result.matches[Number(button.dataset.companyChoice)]);
      }
      icons(matches);
    }catch(error){
      if(!controller.signal.aborted)status.textContent=error.message;
    }
  };
  function short(value,length){return value.length>length?value.slice(0,length-1).trimEnd()+'…':value;}
  function select(company) {
    selection=company;
    details.hidden=false;
    const multiple=!matches.hidden;
    matches.hidden=true;
    const overview='<section class="panel overview-card"><div class="sectiontop"><span class="sectionicon blue">'+icon('building-2')+'</span><div><h2 id="companyTitle" tabindex="-1">'+escape(company.name)+'</h2>'+
      '<div class="meta">'+escape([company.industry,company.location].filter(Boolean).join(' · '))+'</div></div></div>'+
      '<h3>What the company does</h3><p>'+escape(company.description||'An overview is unavailable from the company sources.')+'</p>'+
      '<div class="contact-source-links">'+(company.website?sourceLink(company.website,'Official website'):'')+
      company.sources.map(s=>sourceLink(s.url,s.label)).join('')+'</div></section>';
    details.innerHTML=(multiple?'<button class="link lookup-back" id="backToMatches">Back to company matches</button>':'')+
      '<div class="lookup-details">'+overview+
      '<section class="panel lookup-contacts" aria-labelledby="lookupContactTitle"><h2 id="lookupContactTitle">Professional contacts</h2>'+
      '<div id="lookupContactResults"></div></section></div>';
    if(multiple)byId('backToMatches').onclick=()=>{
      contactRequest?.abort();selection=undefined;details.hidden=true;matches.hidden=false;
      matches.querySelector('[data-company-choice]')?.focus();
    };
    icons(details);
    byId('companyTitle').focus({preventScroll:true});
    void lookupContacts(company);
  }
  department.onchange=()=>{if(selection)void lookupContacts(selection);};

  function contactMarkup(company,result,error) {
    const people=result?.people??[];
    const shared=result?.shared??[];
    const name=company.name.replace(/["()]/g,' ');
    const positioning=department.value?roles[department.value]?.[0]:'recruiter';
    const linkedIn='https://www.linkedin.com/search/results/people/?'+new URLSearchParams({keywords:name+' '+positioning});
    const naukri='https://www.google.com/search?'+new URLSearchParams({q:'site:naukri.com/recruiters "'+name+'" '+positioning});
    const report=error?'The contact lookup is unavailable. The company overview is still available.':
      result.checked?result.checked+' public '+(result.checked===1?'page':'pages')+' checked':
      company.website?'Public company pages could not be checked for contacts.':'No official website was available for a contact search.';
    return '<div class="contact-search"><span role="status">'+report+'</span><button id="lookupRetry" class="link">Search again</button></div>'+
      (people.length?'<div class="lookup-contact-list">'+people.map(c=>rows.card(c)).join('')+'</div>':
        !error&&result.checked?'<p class="lookup-muted">No named professional contacts were found in the pages checked.</p>':'')+
      (shared.length?'<h3 class="contact-subhead">Shared recruiting inboxes</h3>'+shared.map(c=>rows.card(c)).join(''):'')+
      '<div class="meta" role="status" data-contact-message></div>'+
      '<div class="lookup-external"><h3>Continue your search</h3><div class="contact-source-links">'+sourceLink(linkedIn,'Search LinkedIn')+
      sourceLink(naukri,'Search for Naukri profiles')+'</div></div>';
  }
  async function lookupContacts(company,refresh=false) {
    contactRequest?.abort();
    const controller=new AbortController();
    contactRequest=controller;
    const container=byId('lookupContactResults');
    container.innerHTML='<p class="lookup-muted" role="status">Checking public pages for recruiters and team contacts…</p>';
    container.setAttribute('aria-busy','true');
    let contacts,error=false;
    try{
      const params={id:company.id,role:department.value};
      if(refresh)params.refresh='1';
      contacts=(await request('company-contacts',params,controller.signal)).contacts;
    }catch{error=true;}
    if(controller.signal.aborted)return;
    container.setAttribute('aria-busy','false');
    container.innerHTML=contactMarkup(company,contacts,error);
    rows.bind(container);
    byId('lookupRetry').onclick=()=>lookupContacts(company,true);
  }
}

