import {attachInGmail} from './gmail.js';

async function openDraft({draft, file}) {
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(draft?.to) ||
      !draft.subject || draft.subject.length > 250 || !draft.body || draft.body.length > 4000 ||
      !file?.encoded || file.encoded.length > 13981016 || !/\.(pdf|docx|txt)$/i.test(file.name)) {
    throw new Error('Invalid draft');
  }
  const params = new URLSearchParams({view:'cm',fs:'1',to:draft.to,su:draft.subject,body:draft.body});
  const tab = await chrome.tabs.create({url:'https://mail.google.com/mail/?'+params});
  // The user may need to sign in before Gmail loads the compose window.
  const deadline = Date.now()+120000;
  while (Date.now() < deadline) {
    const current = await chrome.tabs.get(tab.id);
    if (current.status === 'complete' && current.url?.startsWith('https://mail.google.com/')) {
      const check = await chrome.scripting.executeScript({
        target:{tabId:tab.id}, func:subject => [...document.querySelectorAll('input[name="subjectbox"]')].some(el=>el.value===subject),
        args:[draft.subject]
      }).catch(()=>[]);
      if(check[0]?.result){
        const [execution] = await chrome.scripting.executeScript({
          target:{tabId:tab.id}, func:attachInGmail, args:[draft.to,draft.subject,file]
        });
        return execution?.result || {ok:false,message:'Check the attachment in the Gmail draft before sending.'};
      }
    }
    await new Promise(resolve => setTimeout(resolve,1000));
  }
  return {ok:false,message:'Gmail did not finish opening the compose window. Check the draft and add your résumé if needed.'};
}
chrome.runtime.onMessage.addListener((request,sender,respond) => {
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || request?.type !== 'compose') return;
  openDraft(request).then(respond, () => respond({ok:false,message:'Check the Gmail tab for the draft and attachment before trying again.'}));
  return true;
});
