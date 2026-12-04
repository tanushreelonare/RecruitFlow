// Accept one attachment request per explicit click on the selected recipient.
let activation;
window.addEventListener('click', event => {
  const button = event.target.closest?.('button[data-reach]');
  if (event.isTrusted && button) activation = {email:button.dataset.reach, until:Date.now()+1500};
}, true);
document.documentElement.dataset.recruitflowGmail = '1';
window.addEventListener('message', async event => {
  const request = event.data;
  if (event.source !== window || event.origin !== location.origin || request?.type !== 'recruitflow:compose') return;
  if (!activation || activation.until < Date.now() || activation.email !== request.draft?.to) return;
  activation = null;
  let result;
  try {
    const file = request.file;
    if (!(file instanceof Blob) || !file.size || file.size > 10*1024*1024 || !/\.(pdf|docx|txt)$/i.test(file.name)) throw new Error();
    const reader = new FileReader();
    const encoded = await new Promise((resolve,reject) => {
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    result = await chrome.runtime.sendMessage({type:'compose', draft:request.draft, file:{name:file.name,encoded}});
  } catch {
    result = {ok:false,message:'Check Gmail for an existing draft. If it has no attachment, add your résumé there.'};
  }
  window.postMessage({type:'recruitflow:result', id:request.id, ...result}, location.origin);
});
