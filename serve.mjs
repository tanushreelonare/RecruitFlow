import { spawn } from 'node:child_process';
import http from 'node:http';
import { loadEnvFile } from 'node:process';
import worker from './dist/server/index.js';

try {
  loadEnvFile(new URL('./.env', import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const host = '127.0.0.1';
const configuredPort = process.env.PORT;
const port = Number(configuredPort || 4173);

const server=http.createServer(async(req,res)=>{
  try {
    const request=new Request(new URL(req.url,'http://127.0.0.1'),{method:req.method,headers:req.headers});
    const response=await worker.fetch(request,process.env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if(req.method==='HEAD')return res.end();
    res.end(Buffer.from(await response.arrayBuffer()));
  }catch{
    res.writeHead(500).end();
  }
});
server.once('listening', () => {
  const url = `http://${host}:${server.address().port}`;
  console.log(`RecruitFlow is ready at ${url}`);

  if (process.platform === 'win32' && process.env.ROLEATLAS_OPEN_BROWSER === '1') {
    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], {
      stdio: 'ignore',
      windowsHide: true,
    });
    browser.on('error', () => console.log(`Open ${url} in your browser.`));
    browser.unref();
  }
});

let usingFallbackPort = false;
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && !configuredPort && !usingFallbackPort) {
    usingFallbackPort = true;
    console.log(`Port ${port} is already in use. Choosing an available port.`);
    server.listen(0, host);
    return;
  }

  console.error(`Could not start RecruitFlow on port ${port}. ${error.message}`);
  process.exitCode = 1;
});

server.listen(port, host);

