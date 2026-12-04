import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze, matchCompanies, scoreCompany} from '../dist/matcher.js';
import {companies} from '../dist/catalog.js';
import {getCompany} from '../worker/companies.js';
import {readResume} from '../dist/readers.js';

test('an uploaded résumé produces the same scores in recommendations and lookup', async () => {
  const file = new File(['Software engineer building mobile apps with React, JavaScript and Node.js. Built REST APIs for UPI payments.'], 'resume.txt');
  const profile = analyze(await readResume(file));
  const role = profile.likely[0].id;
  const ranked = matchCompanies(profile, role);
  assert.equal(role, 'software');
  assert.equal(ranked[0].company.name, 'Sonexa Technologies');
  assert.ok(ranked.some(match => match.company.name === 'Freecharge' && match.overlap.includes('Payments')));
  for (const [index, match] of ranked.entries()) {
    const id = match.company.id ?? 'directory-' + companies.indexOf(match.company);
    const record = await getCompany(id);
    assert.ok(record, match.company.name);
    assert.equal(scoreCompany(profile, role, record).score, match.score, record.name);
    if (index) assert.ok((ranked[index - 1].score ?? -1) >= (match.score ?? -1));
  }
});

test('missing evidence, zero overlap and repeated keywords have distinct outcomes', () => {
  const profile = analyze('Built SQL dashboards throughout my internship.');
  const compare = description => scoreCompany(profile, 'data', {description});
  assert.equal(compare('Independent company.').score, null);
  assert.equal(compare('Develops mobile apps.').score, 0);
  assert.equal(compare('SQL, SQL, SQL and dashboards.').score, 100);
  assert.equal(compare('SQL, SQL, SQL and dashboards.').overlap.length, 2);
});

test('industry experience can rank a company without a recognized role title', () => {
  const profile = analyze('Veterinary practitioner caring for companion animals in a clinic.');
  assert.equal(profile.likely.length, 0);
  const [match] = matchCompanies(profile, '');
  assert.equal(match.company.name, 'Vetic');
  assert.deepEqual(match.overlap, ['Veterinary care']);
});
