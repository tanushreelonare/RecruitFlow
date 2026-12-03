import {roles, aliases, companies} from './catalog.js';

const escapeRegex = s => s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
const pattern = terms => new RegExp('(?:^|[^.\\p{L}\\p{N}])(?:' + terms.map(escapeRegex).join('|') + ')(?=$|[^\\p{L}\\p{N}])','iu');
const skillPatterns = new Map(Object.values(roles).flatMap(r=>r[2].split('|')).map(s=>[s,pattern([s,...(aliases[s]||[])])]));
const rolePatterns = Object.fromEntries(Object.entries(roles).map(([id,r])=>[id,pattern(r[1].split('|'))]));
export function analyze(raw) {
  const text=raw.normalize('NFKC').replace(/\u0000/g,'').trim();
  if (text.length<20 || (text.match(/\p{L}/gu)||[]).length<12)
    throw new Error('There is too little readable text. Paste your résumé or choose a text-based document.');
  if(text.length>250000) throw new Error('Please use a shorter résumé (up to 250,000 characters).');
  const skills=[...skillPatterns].filter(([,p])=>p.test(text)).map(([s])=>s);
  const lines=text.split(/[\r\n•]+|(?<=[.!?])\s+(?=[A-Z])/u).map(s=>s.trim()).filter(Boolean);
  const ranked=Object.entries(roles).map(([id,r])=>{
    const direct=text.match(rolePatterns[id])?.[0].trim();
    const evidence=skills.filter(s=>r[2].split('|').includes(s));
    return {id,direct,evidence,score:(direct?6:0)+evidence.length};
  }).filter(r=>r.score>0).sort((a,b)=>b.score-a.score);
  const likely=ranked.filter(r=>r.score>=Math.min(2,ranked[0]?.score??2) || r.direct);
  const workLine=/\b(?:intern(?:ship)?|engineer|analyst|designer|manager|developer|assistant|associate|coordinator|led|built|designed|created|developed|managed|researched|analyzed|implemented|organised|organized|volunteered|taught|years? of experience)\b/i;
  const experience=lines.filter(l=>l.length>=14 && workLine.test(l)).slice(0,4);
  return {skills,likely,experience,lines};
}
export function matchCompanies(profile,role) {
  const roleEvidence=profile.likely.find(r=>r.id===role);
  return companies.filter(c=>c.practices[role]).map(company=>{
    const p=company.practices[role];
    const overlap=profile.skills.filter(s=>p.skills.includes(s));
    const skills=overlap.length ? overlap : roleEvidence?.evidence??[];
    let explanation='For your chosen role, this company works on '+p.work+'.';
    if(overlap.length){
      explanation='Your '+overlap.slice(0,2).join(' and ')+' experience fits the team’s work in '+p.work+'.';
    }else if(roleEvidence){
      const anchor=roleEvidence.direct||skills.slice(0,2).join(' and ');
      explanation='Your résumé mentions '+anchor+'. This company has related '+roles[role][0].toLowerCase()+' work in '+p.work+'.';
    }
    const evidence=profile.lines.find(l=>skills.some(s=>skillPatterns.get(s).test(l)) && l.length>20) || profile.lines.find(l=>rolePatterns[role].test(l));
    return {company,overlap,explanation,evidence};
  }).sort((a,b)=>b.overlap.length-a.overlap.length);
}

