import assert from 'node:assert/strict';
import test from 'node:test';
import {analyze} from '../dist/matcher.js';
import {outreachDraft,gmailComposeUrl} from '../dist/outreach.js';
import {attachInGmail} from '../gmail-extension/gmail.js';

test('Gmail compose contains one addressed, personalized draft',()=>{
  const company={name:'A & B',description:'Data analytics and SQL dashboards.'};
  const contact={name:'Zoë',email:'zoe@example.org'};
  const profile=analyze('Data analyst intern. Built dashboards using SQL.');
  const draft=outreachDraft(company,contact,{profile,role:'data'});
  const url=new URL(gmailComposeUrl(draft));
  assert.equal(url.hostname,'mail.google.com');
  assert.equal(url.searchParams.get('to'),contact.email);
  assert.match(url.searchParams.get('su'),/Data analyst opportunities at A & B/);
  assert.match(url.searchParams.get('body'),/^Hi Zoë,\n\n/);
  assert.match(draft.body,/SQL/);
  const shared=outreachDraft(company,{email:'careers@example.org'},null);
  assert.match(shared.body,/Hello A & B team/);
  assert.doesNotMatch(shared.body,/undefined|background includes/);
});

test('attachment handoff preserves original bytes and filename in the addressed composer',async ()=>{
  const file={name:'résumé.pdf',encoded:'AP+A/w=='};
  const to='recruiting@example.org',subject='Job opportunities';
  let attached;
  const editor={contains:()=>false};
  const picker={accept:'',dispatchEvent(event){
    if(event.type==='change')attached=this.files[0];
  }};
  const recipient={getAttribute:key=>key==='email'?to:null};
  const root={querySelector:()=>editor,querySelectorAll(selector){
    if(selector.includes('subjectbox'))return [field];
    if(selector.includes('[email]'))return [recipient];
    if(selector.includes('input[type="file"]'))return [picker];
    return attached?[{getAttribute:()=>null,textContent:attached.name}]:[];
  }};
  const field={parentElement:root,value:subject};
  const oldDocument=globalThis.document,oldTransfer=globalThis.DataTransfer;
  globalThis.document={querySelectorAll:()=>[field]};
  globalThis.DataTransfer=class{files=[];items={add:file=>this.files.push(file)};};
  try{
    const result=await attachInGmail(to,subject,file);
    assert.equal(result.ok,true);
    assert.equal(attached.name,file.name);
    assert.equal(attached.type,'application/pdf');
    assert.deepEqual([...new Uint8Array(await attached.arrayBuffer())],[0,255,128,255]);
  }finally{globalThis.document=oldDocument;globalThis.DataTransfer=oldTransfer;}
});

