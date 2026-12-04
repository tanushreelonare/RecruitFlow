import {roles} from '../dist/catalog.js';
import {isDiscoveryTerm} from '../dist/matcher.js';
import {searchLangSearch} from './public-recruiting-sources.js';

const boards = ['jobs.lever.co', 'job-boards.greenhouse.io', 'jobs.ashbyhq.com'];
const clean = value => typeof value === 'string' ? value.replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim() : '';

// Parse the employer from each board's own posting-title convention. A general
// search result or a board landing page does not establish employer identity.
function readPosting(hit) {
  let url;
  try { url = new URL(hit.url); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !boards.includes(url.hostname)) return null;
  const title = clean(hit.name);
  const parts = url.pathname.split('/').filter(Boolean);
  const [tenant] = parts;
  if (!/^[\w.-]{1,90}$/.test(tenant || '')) return null;
  let name, job;
  if (url.hostname === 'job-boards.greenhouse.io') {
    if (parts.length !== 3 || parts[1] !== 'jobs' || !/^\d+$/.test(parts[2])) return null;
    [, job, name] = title.match(/^Job Application for (.+) at (.+)$/i) || [];
  } else {
    if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(parts[1] || '') ||
        parts.length > 3 || parts[2] && !['apply','application'].includes(parts[2])) return null;
    url.pathname = '/' + tenant + '/' + parts[1];
    if (url.hostname === 'jobs.lever.co') [, name, job] = title.match(/^(.+?)\s+[-–—]\s+(.+)$/) || [];
    else [, job, name] = title.match(/^(.+) @ (.+)$/) || [];
  }
  if (!name || name.length > 90 || !job || !/\p{L}/u.test(name)) return null;
  url.search = ''; url.hash = '';
  return {board:url.hostname+'/'+tenant.toLowerCase(), name, url:url.href,
    title:job.slice(0,160), excerpt:clean(hit.snippet).slice(0,1200)};
}

export function searchCriteria(params) {
  const role = params.get('role') || '';
  const terms = [...new Set(params.getAll('term'))];
  if ((role && !Object.hasOwn(roles,role)) || terms.length > 6 || !terms.every(isDiscoveryTerm) || (!role && !terms.length)) return null;
  return {role,terms};
}

export async function discoverEmployers({role,terms},key,signal) {
  if (!key?.trim()) return {status:'unconfigured',companies:[]};
  const focus = [roles[role]?.[0], ...terms].filter(Boolean).join(' ');
  const responses = await Promise.allSettled(boards.map(host =>
    searchLangSearch({query:'site:'+host+' '+focus, count:10, summary:false},key,signal)));
  const groups = new Map();
  for (const result of responses) {
    if (result.status !== 'fulfilled') continue;
    for (const hit of result.value) {
      const post = hit && readPosting(hit);
      if (!post) continue;
      const group = groups.get(post.board) || {name:post.name, webDiscovered:true, sources:[]};
      if (!group.sources.some(source => source.url === post.url)) {
        group.sources.push({url:post.url,label:post.title,excerpt:post.excerpt});
      }
      groups.set(post.board, group);
    }
  }
  const companies = [...groups.values()].map(group => ({...group,
    description:group.sources.map(source => source.label+' — '+source.excerpt).join('\n')}));
  const success = responses.filter(result => result.status === 'fulfilled').length;
  return {status:success === boards.length ? 'searched' : success ? 'partial' : 'unavailable',companies};
}
