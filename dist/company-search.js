import {contactRows} from './contact-panel.js';
import {scoreCompany,scoreEvidence,employerName} from './matcher.js';
import {roles} from './catalog.js';

export function initCompanySearch(helpers) {
  const {icon,icons,escape,sourceLink,getResume,getWebMatch}=helpers;
  const byId=id=>document.getElementById(id);
  const modes=[byId('resumeMode'),byId('companyMode')];
  const views=[byId('resumeWorkspace'),byId('companyWorkspace')];
  const form=byId('companySearchForm');
  const query=byId('companyQuery');
  const status=byId('companyStatus');
  const details=byId('companyDetails');
  const rows=contactRows(helpers);
  let searchRequest;
  let displayedCompanies=[];

  function corroborates(record,web){
    if(!record.website || !web || employerName(record.name)!==employerName(web.name))return false;
    const identifiers=[employerName(web.name), ...web.sources.map(source=>employerName(new URL(source.url).pathname.split('/')[1]))];
    return new URL(record.website).hostname.split('.').some(part=>identifiers.includes(employerName(part)));
  }

  function refreshCompatibility() {
    const resume=getResume();
    for(const panel of details.querySelectorAll('[data-fit-index]')){
      const record=displayedCompanies[Number(panel.dataset.fitIndex)];
      rows.refreshOutreach(panel.closest('.lookup-company'),record);
      if(!resume){
        panel.innerHTML='<h3>Résumé compatibility</h3><button type="button" class="link">Add your résumé to see your match</button>';
        panel.querySelector('button').onclick=()=>{modes[0].click();byId('browse').focus();};
        continue;
      }
      const web=getWebMatch(record.name);
      const evidence=corroborates(record,web)?web:record;
      const fit=scoreCompany(resume.profile,resume.role,evidence);
      const focus=roles[resume.role]?.[0] || 'All recognized skills';
      panel.innerHTML='<h3>Résumé compatibility <span class="fit-score">'+
        (fit.score===null?'Unscored':fit.score+'%')+'</span></h3><div class="meta">'+escape(focus)+' · '+escape(fit.basis)+'</div>'+
        '<p>'+escape(fit.explanation)+'</p>'+
        (fit.score===null?'':'<div class="meta">'+scoreEvidence(fit)+'</div>')+
        (evidence===record?'':'<div class="contact-source-links">'+evidence.sources.map(source=>sourceLink(source.url,source.label)).join('')+'</div>');
      icons(panel);
    }
  }

  for(const [index,button] of modes.entries()){
    button.onclick=()=>{
      for(const [i,mode] of modes.entries()){
        mode.setAttribute('aria-pressed',String(i===index));
        views[i].hidden=i!==index;
      }
      if(index===1)query.focus();
    };
  }

  async function request(path,params,signal) {
    const response=await fetch('./api/'+path+'?'+new URLSearchParams(params),{signal});
    const unavailable='The lookup is temporarily unavailable. Try again.';
    if(response.status>=500)throw new Error(unavailable);
    if(!response.headers.get('content-type')?.includes('application/json')){
      if(response.status===404&&location.hostname==='127.0.0.1'){
        throw new Error('Company search is unavailable at this address. Open the URL printed by the RecruitFlow launcher.');
      }
      throw new Error(unavailable);
    }
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||unavailable);
    return data;
  }

  function overview(company,index) {
    const website=company.website?sourceLink(company.website,new URL(company.website).hostname.replace(/^www\./,'')):
      '<span class="meta">Official website unavailable</span>';
    return '<article class="panel lookup-company" aria-labelledby="companyTitle-'+index+'">'+
      '<div class="lookup-details"><section class="overview-card"><div class="sectiontop"><span class="sectionicon blue">'+icon('building-2')+'</span>'+
      '<div><h2 id="companyTitle-'+index+'">'+escape(company.name)+'</h2><div class="meta">'+
      escape([company.industry,company.location].filter(Boolean).join(' · '))+'</div></div></div>'+
      '<div class="lookup-website">'+website+'</div><h3>'+(company.webDiscovered?'Recruiting evidence':'What the company does')+'</h3><p>'+
      escape(company.webDiscovered?company.sources[0].excerpt||company.sources[0].label:company.description||'An overview is unavailable from the company sources.')+'</p>'+
      '<div class="contact-source-links">'+company.sources.map(source=>sourceLink(source.url,source.label)).join('')+'</div>'+
      '<div class="lookup-fit" data-fit-index="'+index+'"></div></section><section class="lookup-contacts" aria-label="Contacts at '+escape(company.name)+'">'+
      '<div class="lookup-results" aria-busy="true"><p class="lookup-muted">Waiting to check public sources…</p></div></section></div></article>';
  }

  form.onsubmit=async event=>{
    event.preventDefault();
    searchRequest?.abort();
    const controller=new AbortController();
    searchRequest=controller;
    const {signal}=controller;
    details.hidden=true;
    status.textContent='Looking up companies…';
    try {
      const name=query.value.trim();
      const web=getWebMatch(name);
      let result;
      try{result=await request('companies',{q:name},signal);}
      catch(error){if(!web||signal.aborted)throw error;result={matches:[],partial:true};}
      if(signal.aborted)return;
      const {matches,partial}=result;
      if(web){
        // Attach posting evidence only when a matching name and official domain
        // corroborate the employer. Keep ambiguous company records separate.
        if(!matches.some(company=>corroborates(company,web)))matches.unshift(web);
      }
      if(!matches.length){
        status.textContent=partial?'Some company sources are unavailable. Try again or search using the full company name.':'No matching company found. Try the full company name.';
        return;
      }
      status.textContent=partial?'Some company sources are unavailable. Showing the matches found.':
        matches.length>1?matches.length+' matching companies':'';
      displayedCompanies=matches;
      details.innerHTML=matches.map(overview).join('');
      refreshCompatibility();
      details.hidden=false;
      icons(details);
      const panels=[...details.querySelectorAll('.lookup-results')];
      // Start automatically for every match and keep requests for different companies independent.
      let next=0;
      async function searchNext(){
        while(!signal.aborted&&next<matches.length){
          const index=next++;
          await lookupContacts(matches[index],panels[index],signal);
        }
      }
      await Promise.all(Array.from({length:Math.min(matches.length,2)},searchNext));
    }catch(error){
      if(!signal.aborted)status.textContent=error.message;
    }
  };

  function contactMarkup(company,result) {
    const people=(result?.people??[]).filter(contact=>contact.emailType!=='personal-recruiting');
    const personal=(result?.people??[]).filter(contact=>contact.emailType==='personal-recruiting');
    const shared=result?.shared??[];
    const profiles=result?.listed??[];
    const name=company.name.replace(/["()]/g,' ');
    const linkedIn='https://www.linkedin.com/search/results/people/?'+new URLSearchParams({keywords:name});
    const naukri='https://www.google.com/search?'+new URLSearchParams({q:'site:naukri.com/recruiters "'+name+'"'});
    const indeed='https://www.indeed.com/jobs?'+new URLSearchParams({q:name});
    const glassdoor='https://www.glassdoor.com/Job/jobs.htm?'+new URLSearchParams({'sc.keyword':name});
    const web='https://www.google.com/search?'+new URLSearchParams({q:'"'+name+'" (hiring OR recruiter OR "send your resume")'});
    const linkedinPosts='https://www.google.com/search?'+new URLSearchParams({q:'site:linkedin.com/posts "'+name+'" (hiring OR recruiter)'});
    const instagram='https://www.google.com/search?'+new URLSearchParams({q:'site:instagram.com "'+name+'" (hiring OR careers OR jobs)'});
    const count=people.length+' public work '+(people.length===1?'email':'emails')+' found';
    const report=!result?'Contact search is temporarily unavailable.':
      result.checked?result.checked+' public '+(result.checked===1?'page':'pages')+' checked':
      ({
        'too-large':'Public pages exceeded the scan’s size limit.',
        dns:'The scan could not verify the company website’s public address.',
        'access-denied':'The website refused access to the scanner.',
        'rate-limited':'The website limited automated requests. Try again later.',
        'robots-blocked':'The website’s crawler rules disallow these pages.',
        'robots-unreachable':'The scan could not read the website’s crawler rules.',
        unreachable:'The scanner could not connect to the website.',
      }[result.reason]??(company.website?'Public pages could not be checked.':'No official website was available to check for contacts.'));
    const leads=result?.leads??[];
    const indexStatus=result?.webStatus==='unconfigured'?'Automatic web search requires a connected LangSearch key.':
      result?.webStatus==='unavailable'?'LangSearch was unavailable.':
      result?.webStatus==='partial'?'LangSearch returned partial results.':
      result?.webStatus==='searched'?'Public web search by LangSearch.':'';
    return '<h3 class="lookup-email-count">'+(result?.checked||result?.verifiedExternal?count:'Contact scan incomplete')+'</h3>'+
      '<div class="contact-search"><span role="status">'+report+'</span>'+
      (company.website?'<button class="link" type="button" data-lookup-retry>Search again</button>':'')+'</div>'+
      (result?.platforms?.length?'<p class="lookup-muted">Job boards checked: '+escape(result.platforms.join(', '))+'</p>':'')+
      (result?.verifiedExternal?'<p class="lookup-muted">Includes '+result.verifiedExternal+' sourced '+(result.verifiedExternal===1?'contact':'contacts')+' from previously published hiring posts.</p>':'')+
      (people.length?'<div class="lookup-contact-list">'+people.map(c=>rows.card(c)).join('')+'</div>':'')+
      (personal.length?'<h3 class="contact-subhead">Personal-domain emails published for recruiting</h3>'+personal.map(c=>rows.card(c)).join(''):'')+
      (shared.length?'<h3 class="contact-subhead">Shared company inboxes</h3>'+shared.map(c=>rows.card(c)).join(''):'')+
      (profiles.length?'<details class="lookup-profiles"><summary>'+profiles.length+' professional '+(profiles.length===1?'profile':'profiles')+
        ' without a published email</summary>'+profiles.map(c=>rows.card(c)).join('')+'</details>':'')+
      '<div class="meta" role="status" data-contact-message></div>'+
      (leads.length?'<div class="lookup-external"><h3>Recruiting leads from other sites</h3><ul class="lookup-leads">'+
        leads.map(lead=>'<li>'+sourceLink(lead.url,lead.platform+' · '+lead.title)+'</li>').join('')+'</ul></div>':'')+
      '<div class="lookup-external"><h3>Search other sources</h3>'+
      (indexStatus?'<p class="lookup-muted">'+indexStatus+'</p>':'')+'<div class="contact-source-links">'+sourceLink(web,'Search the web')+
      sourceLink(linkedIn,'Search LinkedIn people')+sourceLink(linkedinPosts,'Search LinkedIn hiring posts')+
      sourceLink(instagram,'Search Instagram hiring posts')+
      sourceLink(naukri,'Search for Naukri profiles')+sourceLink(indeed,'Search Indeed jobs')+
      sourceLink(glassdoor,'Search Glassdoor jobs')+'</div></div>';
  }

  async function lookupContacts(company,container,signal,refresh=false) {
    container.innerHTML='<p class="lookup-muted" role="status">Checking employer pages, job boards, and available web sources…</p>';
    container.setAttribute('aria-busy','true');
    let contacts;
    try{
      const params=company.webDiscovered?{employer:company.name}:{id:company.id};
      if(refresh)params.refresh='1';
      contacts=(await request('company-contacts',params,signal)).contacts;
    }catch{}
    if(signal.aborted)return;
    container.setAttribute('aria-busy','false');
    container.innerHTML=contactMarkup(company,contacts);
    rows.bind(container,company);
    const retry=container.querySelector('[data-lookup-retry]');
    if(retry)retry.onclick=()=>lookupContacts(company,container,signal,true);
  }
  function searchForEmployer(company){
    modes[1].click();
    query.value=company.name;
    form.requestSubmit();
  }
  return {refreshCompatibility,lookupContacts,searchForEmployer};
}

