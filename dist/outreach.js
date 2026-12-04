import {roles} from './catalog.js';
import {scoreCompany} from './matcher.js';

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
