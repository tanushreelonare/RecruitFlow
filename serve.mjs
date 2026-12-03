import http from 'node:http';
import worker from './dist/server/index.js';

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
server.listen(Number(process.env.PORT||4173),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));

