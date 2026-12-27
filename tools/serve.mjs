// Local review server, no dependencies. Only serve the public studio.
import {createServer} from 'node:http';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=await realpath(fileURLToPath(new URL('../studio',import.meta.url)));
const mime={'.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.ttf':'font/ttf',
  '.webp':'image/webp','.json':'application/json','.wasm':'application/wasm','.mp4':'video/mp4','.vtt':'text/vtt'};
const port=Number(process.argv[2]??8731);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Expected a port from 1024 to 65535');
const server=createServer(async(req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method))throw Error();
    const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname).slice(1)||'index.html';
    if(name.split('/').some(p=>!p||p.startsWith('.')))throw Error();
    const file=await realpath(resolve(base,name)),type=mime[extname(file)];
    if(!type||!file.startsWith(base+sep))throw Error();
    const data=await readFile(file);
    const headers={'Content-Type':type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','Accept-Ranges':'bytes'};
    const m=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if(m){
      const start=Number(m[1]),end=m[2]?Math.min(Number(m[2]),data.length-1):data.length-1;
      if(start>=data.length||end<start){res.writeHead(416,{'Content-Range':'bytes */'+data.length});res.end();return}
      headers['Content-Range']='bytes '+start+'-'+end+'/'+data.length;
      headers['Content-Length']=end-start+1;
      res.writeHead(206,headers);res.end(req.method==='GET'?data.subarray(start,end+1):null);
    }else{
      headers['Content-Length']=data.length;
      res.writeHead(200,headers);res.end(req.method==='GET'?data:null);
    }
  }catch{res.writeHead(404);res.end('Not found')}
});
server.listen(port,'127.0.0.1',()=>console.log('Reshoot.blood • http://127.0.0.1:'+port+'/'));
