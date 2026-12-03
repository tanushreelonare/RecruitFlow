import { mkdir, copyFile } from 'node:fs/promises';
const dest = 'dist/assets';
await mkdir(dest, {recursive:true});
const files = {
  'pdf.mjs':'pdfjs-dist/build/pdf.min.mjs',
  'pdf.worker.mjs':'pdfjs-dist/build/pdf.worker.min.mjs',
  'fflate.mjs':'fflate/esm/browser.js',
  'dm-sans.woff2':'@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'pdf-license.txt':'pdfjs-dist/LICENSE',
  'fflate-license.txt':'fflate/LICENSE',
  'font-license.txt':'@fontsource-variable/dm-sans/LICENSE',
  'icons-license.txt':'lucide-static/LICENSE'
};
for (const name of ['map','layout-dashboard','info','file-text','upload','lock-keyhole','scan-line','layers','contact','building-2','book-open','chevron-down','x','mail','link','copy','check','compass','map-pin','file-search','briefcase-business','text-cursor-input','users','external-link','route','sliders-horizontal','sparkles']) {
  files[name + '.svg'] = 'lucide-static/icons/' + name + '.svg';
}
for (const [name, path] of Object.entries(files)) await copyFile('node_modules/' + path, dest + '/' + name);
