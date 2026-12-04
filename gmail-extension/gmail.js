// Chrome serializes this function into the new Gmail tab. Keep its dependencies local.
export async function attachInGmail(to, subject, file) {
  const pause = () => new Promise(resolve => setTimeout(resolve,250));
  function composer() {
    for (const field of document.querySelectorAll('input[name="subjectbox"]')) {
      if (field.value !== subject) continue;
      let root = field.parentElement;
      while (root) {
        const editor = root.querySelector('[contenteditable="true"][role="textbox"], [contenteditable="true"][g_editable="true"]');
        const recipients = root.querySelectorAll('[email],[data-hovercard-id],[name="to"],[data-email]');
        const addressed = [...recipients].some(el =>
          [el.getAttribute('email'),el.getAttribute('data-hovercard-id'),el.getAttribute('data-email'),el.value]
            .some(value => value?.trim().toLowerCase() === to.toLowerCase()));
        if (editor && addressed && root.querySelectorAll('input[name="subjectbox"]').length === 1) return {root,editor};
        root = root.parentElement;
      }
    }
  }
  let compose;
  const readyBy = Date.now()+30000;
  while (!(compose=composer()) && Date.now()<readyBy) await pause();
  if (!compose) return {ok:false,message:'The addressed Gmail compose window could not be identified. Check the recipient and attach your résumé in Gmail.'};
  const types={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',txt:'text/plain'};
  const bytes=Uint8Array.from(atob(file.encoded), ch=>ch.charCodeAt(0));
  const transfer=new DataTransfer();
  transfer.items.add(new File([bytes],file.name,{type:types[file.name.split('.').pop().toLowerCase()]}));
  const inputs=[...compose.root.querySelectorAll('input[type="file"]')].filter(input =>
    !input.disabled && !input.webkitdirectory && (!input.accept || input.accept==='*/*'));
  const picker=inputs.length===1 && compose.root!==document.body && compose.root!==document.documentElement && inputs[0];
  if (picker) {
    picker.files=transfer.files;
    picker.dispatchEvent(new Event('input',{bubbles:true}));
    picker.dispatchEvent(new Event('change',{bubbles:true}));
  } else {
    const rect=compose.editor.getBoundingClientRect();
    const clientX=Math.max(0,Math.min(innerWidth-1,rect.left+rect.width/2));
    const clientY=Math.max(0,Math.min(innerHeight-1,rect.top+rect.height/2));
    const options={bubbles:true,cancelable:true,dataTransfer:transfer,clientX,clientY};
    compose.editor.dispatchEvent(new DragEvent('dragenter',options));
    compose.editor.dispatchEvent(new DragEvent('dragover',options));
    await pause();
    // Gmail can insert its attachment drop target above the editor during a drag.
    const target=document.elementFromPoint(clientX,clientY) || compose.editor;
    target.dispatchEvent(new DragEvent('dragover',options));
    target.dispatchEvent(new DragEvent('drop',options));
  }
  const attachedBy=Date.now()+20000;
  while (Date.now()<attachedBy) {
    const labels=compose.root.querySelectorAll('a, [download], [title], [aria-label], span, div[dir="ltr"], .vI');
    if ([...labels].some(el=>!compose.editor.contains(el) &&
      [el.getAttribute('download'),el.title,el.getAttribute('aria-label'),el.textContent?.trim()]
        .some(value=>value===file.name))) {
      return {ok:true,message:'Gmail shows '+file.name+' in the draft. Review it before sending.'};
    }
    await pause();
  }
  const message='RecruitFlow could not confirm the attachment. Check for '+file.name+' and use Gmail’s paperclip if needed.';
  const notice=document.createElement('p');
  notice.setAttribute('role','status');
  notice.textContent=message;
  compose.root.prepend(notice);
  return {ok:false,message};
}
