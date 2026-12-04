import {roles, aliases, companies} from './catalog.js';
import {listedEmployers, verifiedCompanies} from './listed-employers.js';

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
  return {skills,likely,experience,lines,areas:detected(areaPatterns, text)};
}
// Terms describing the work itself also support companies with only a business overview.
const areas = {
  'Software development': ['software developer', 'software engineer', 'software engineering', 'software development', 'business software', 'custom software', 'enterprise software'],
  'Web development': ['web developer', 'web development', 'web applications', 'websites'],
  'Mobile development': ['mobile apps', 'mobile applications', 'mobile developer', 'mobile development'],
  'Data analytics': ['data analyst', 'data analysis', 'data analytics', 'business intelligence', 'analytics consulting'],
  'Cloud systems': ['cloud', 'cloud computing', 'cloud infrastructure'],
  'Machine learning': ['artificial intelligence', 'machine learning'],
  'Digital marketing': ['digital marketing', 'search marketing', 'digital marketer'],
  'Recruiting': ['recruiter', 'recruitment', 'recruiting', 'talent acquisition'],
  'Finance': ['financial services', 'banking', 'financial analysis', 'financial analyst'],
  'Payments': ['payment', 'payments', 'upi', 'payment processing'],
  'Veterinary care': ['veterinary', 'veterinarian', 'veterinary care'],
  'Cybersecurity': ['cybersecurity', 'cyber security', 'information security'],
  'Telecommunications': ['telecom', 'telecommunications', 'telecommunication'],
  'Electronics': ['electronics', 'semiconductor', 'semiconductors'],
  'Manufacturing': ['manufacturing', 'industrial production'],
  'E-commerce': ['e-commerce', 'ecommerce'],
  'Healthcare': ['healthcare', 'health care'],
  'Insurance': ['insurance'],
  'Logistics': ['logistics', 'supply chain'],
};
const areaPatterns = new Map(Object.entries(areas).map(([term, aliases]) => [term, pattern([term, ...aliases])]));
const termPatterns = new Map([...skillPatterns, ...areaPatterns].map(([term]) =>
  [term, pattern([term, ...(aliases[term] || []), ...(areas[term] || [])])]));
const detected = (patterns, text) => [...patterns].filter(([, regex]) => regex.test(text)).map(([term]) => term);
const roleSkills = Object.fromEntries(Object.entries(roles).map(([id, role]) =>
  [id, new Set([...role[2].split('|'), ...companies.flatMap(company => company.practices[id]?.skills || [])])]));
const broaderDirectory = [...listedEmployers, ...verifiedCompanies];
export const isDiscoveryTerm = term => termPatterns.has(term);
export function discoveryTerms(profile, role) {
  const focused = profile.skills.filter(term => !role || roleSkills[role]?.has(term));
  return [...new Set([...focused.slice(0,4), ...profile.areas, ...focused])].slice(0,6);
}
export const employerName = value => value.normalize('NFKC').toLowerCase()
  .replace(/(?:[\s,]+(?:inc\.?|ltd\.?|limited|llc|corp\.?|corporation))+$/i,'').replace(/[^\p{L}\p{N}]/gu,'');
const directoryNames = new Set([...companies, ...broaderDirectory].flatMap(c =>
  [c.name, ...(c.aliases || [])].map(employerName)));

export function scoreCompany(profile, role, company) {
  const directory = company.practices ? company : companies.find(entry => entry.name === company.directoryName);
  const practice = directory?.practices[role];
  const overview = [company.industry, company.description].filter(Boolean).join('. ');
  const companyTerms = practice ? practice.skills : detected(termPatterns, overview);
  const selectedSkills = [...profile.skills, ...profile.areas].filter(skill => !role || roleSkills[role]?.has(skill));
  const resumeTerms = new Set(practice ? selectedSkills : [...selectedSkills, ...profile.areas]);
  const overlap = companyTerms.filter(term => resumeTerms.has(term));
  const basis = practice ? 'role profile' : company.webDiscovered ? 'recruiting page' : 'company overview';
  const score = companyTerms.length && resumeTerms.size
    ? Math.round(200 * overlap.length / (companyTerms.length + resumeTerms.size)) : null;
  let explanation;
  if (!companyTerms.length) {
    explanation = 'The ' + basis + ' lists too little skill or industry detail to score.';
  } else if (!resumeTerms.size) {
    explanation = 'There is too little recognized résumé evidence for this comparison.';
  } else if (overlap.length) {
    explanation = 'Your résumé and the ' + basis + ' both mention ' + overlap.slice(0, 4).join(', ') + '.';
  } else {
    explanation = 'The recognized terms in your résumé and the ' + basis + ' have no overlap.';
  }
  return {score, overlap, explanation, basis, resumeCount:resumeTerms.size, companyCount:companyTerms.length, practice};
}

export function scoreEvidence(fit) {
  const count = fit.overlap.length;
  const detail = count + ' shared ' + (count === 1 ? 'term' : 'terms') + ' · ' +
    fit.resumeCount + ' résumé / ' + fit.companyCount + ' company';
  return Math.min(fit.resumeCount, fit.companyCount) === 1 ? detail + ' · limited evidence' : detail;
}

export function matchCompanies(profile, role, sample = false, webCompanies = []) {
  const directory = companies.filter(company => company.practices[role]);
  const external = webCompanies.filter(company => !directoryNames.has(employerName(company.name)));
  const candidates = sample ? directory : [...directory, ...broaderDirectory, ...external];
  const sorted = candidates.map(company => {
    const fit = scoreCompany(profile, role, company);
    return {company, ...fit};
  }).filter(match => match.practice || match.overlap.length)
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.overlap.length - a.overlap.length ||
      a.company.name.localeCompare(b.company.name));
  const seen = new Set();
  return sorted.filter(({company}) => {
    const key = employerName(company.name);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

