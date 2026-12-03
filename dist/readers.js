export async function readResume(file) {
  if(!file || !file.size) throw new Error('This file is empty. Choose another résumé.');
  if(file.size>10*1024*1024) throw new Error('This file is larger than 10 MB. Choose a smaller file or paste your text.');
  const ext=file.name.split('.').pop().toLowerCase();
  if(ext==='txt') return file.text();
  if(ext==='docx') {
    const {unzipSync,strFromU8}=await import('./assets/fflate.mjs');
    const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
      if(entry.name!=='word/document.xml') return false;
      if(entry.originalSize>12*1024*1024) throw new Error('This document is too large to read.');
      return true;
    }});
    if(!entries['word/document.xml']) throw new Error('This Word file has no readable document. Try pasting the text.');
    const doc=new DOMParser().parseFromString(strFromU8(entries['word/document.xml']),'application/xml');
    const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    return [...doc.getElementsByTagNameNS(ns,'p')].map(p=>[...p.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent).join('')).join('\n');
  }
  if(ext==='pdf'){
    const pdfjs=await import('./assets/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc=new URL('./assets/pdf.worker.mjs',import.meta.url).href;
    const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true});
    try {
      const pdf=await task.promise;
      if(pdf.numPages>50) throw new Error('Please use a résumé of 50 pages or fewer.');
      const pages=[];
      for(let i=1;i<=pdf.numPages;i++){
        const page=await pdf.getPage(i);
        const {items}=await page.getTextContent();
        pages.push(items.map(t=>(t.str||'')+(t.hasEOL?'\n':' ')).join(''));
        page.cleanup();
      }
      const text=pages.join('\n').trim();
      if(!text) throw new Error('This PDF looks scanned. Paste the résumé text or choose a text-based PDF.');
      return text;
    } catch(e) {
      if(e.name==='PasswordException') throw new Error('This PDF is password protected. Choose an unlocked copy or paste the text.');
      throw e;
    } finally { await task.destroy(); }
  }
  throw new Error('Choose a PDF, DOCX, or TXT résumé, or paste your text below.');
}

