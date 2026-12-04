import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {extname, resolve} from 'node:path';
import {build} from 'esbuild';
import {zipSync} from 'fflate';

const mediaTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const files={};
async function collect(directory){
  for(const entry of await readdir('dist'+directory,{withFileTypes:true})){
    const path=directory+'/'+entry.name;
    if(entry.isDirectory()&&path==='/assets')await collect(path);
    if(!entry.isFile()||!mediaTypes[extname(path)])continue;
    files[path]=[mediaTypes[extname(path)],(await readFile('dist'+path)).toString('base64')];
  }
}
await collect('');
const extensionFiles={};
for(const name of ['manifest.json','bridge.js','background.js','gmail.js']){
  extensionFiles[name]=await readFile('gmail-extension/'+name);
}
files['/assets/recruitflow-gmail.zip']=['application/zip',Buffer.from(zipSync(extensionFiles)).toString('base64')];
await mkdir('dist/server',{recursive:true});
await build({
  entryPoints:[resolve('worker/index.js')],bundle:true,format:'esm',platform:'browser',
  outfile:'dist/server/index.js',
  plugins:[{name:'site-assets',setup(build){
    build.onResolve({filter:/^site-assets$/},()=>({path:resolve('dist'),namespace:'site-assets'}));
    build.onLoad({filter:/.*/,namespace:'site-assets'},()=>({contents:'export default '+JSON.stringify(files),loader:'js'}));
  }}]
});

