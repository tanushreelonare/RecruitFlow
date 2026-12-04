import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discoverEmployers,searchCriteria} from '../worker/employer-search.js';
import {analyze,discoveryTerms,matchCompanies} from '../dist/matcher.js';

const posting='https://jobs.lever.co/metriclab/ab329311-0000-4000-9000-001122334455';
const hit={name:'Metric Lab - Data Analyst',url:posting,snippet:'Build SQL dashboards in Python.'};
const resume=analyze('Data analyst intern. Built dashboards using SQL and Python. Contact test@example.org.');
const criteria={role:'data',terms:discoveryTerms(resume,'data')};
const reply=pages=>Response.json({data:{webPages:{value:pages}}});

test('search sends canonical role and skill terms and merges attributed web employers into the top ten',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(url,'https://api.langsearch.com/v1/web-search');
    const query=JSON.parse(options.body).query;
    requests.push(query);
    if(query.includes('greenhouse'))return new Response(null,{status:503});
    if(query.includes('ashby'))return reply([]);
    return reply([hit,{...hit,url:posting+'/apply?ref=duplicate'},{...hit,url:'https://example.com/article'},
      {...hit,name:'Directory of best employers'}, {...hit,name:'Quantzig - Data Analyst',url:posting.replace('metriclab','quantzig')}]);
  });
  const found=await discoverEmployers(criteria,'test-key',new AbortController().signal);
  assert.equal(found.status,'partial');
  assert.equal(requests.length,3);
  assert.ok(requests.every(q=>q.includes('Data analyst') && q.includes('SQL') && !q.includes('@')));
  const discovered=found.companies.find(c=>c.name==='Metric Lab');
  assert.deepEqual(discovered.sources.map(s=>s.url),[posting]);
  const ranked=matchCompanies(resume,'data',false,found.companies);
  assert.ok(ranked.slice(0,10).some(match=>match.company===discovered && match.score>0));
  assert.equal(ranked.filter(r=>r.company.name==='Quantzig').length,1);
  assert.ok(ranked.every((row,i)=>!i || (ranked[i-1].score??-1)>=(row.score??-1)));
});

test('discovery distinguishes a missing key, failed provider and successful empty searches',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:401}));
  assert.equal((await discoverEmployers(criteria,'')).status,'unconfigured');
  assert.equal(fetch.mock.callCount(),0);
  assert.equal((await discoverEmployers(criteria,'test-key')).status,'unavailable');
  fetch.mock.mockImplementation(async()=>reply([]));
  assert.deepEqual(await discoverEmployers(criteria,'test-key'),{status:'searched',companies:[]});
});

test('the discovery endpoint accepts only known search terms and roles',()=>{
  assert.deepEqual(searchCriteria(new URLSearchParams('role=data&term=SQL&term=SQL')), {role:'data',terms:['SQL']});
  for(const query of ['term=private%40example.com','role=constructor','role=data&term=arbitrary','']){
    assert.equal(searchCriteria(new URLSearchParams(query)),null);
  }
});
