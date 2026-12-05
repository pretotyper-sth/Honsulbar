import {readFileSync} from 'node:fs';
import {PAIR_QA_GROUPS} from '../src/qa/pair-scenarios.js';
import {createPairGameLab as createLab} from '../src/qa/pair-lab.js';
export function createPairGameLab(options={}){
 const photos=Object.fromEntries([1,2,4].map(n=>[n,`data:image/jpeg;base64,${readFileSync(new URL(`../scripts/local-guests/${n}.jpg`,import.meta.url)).toString('base64')}`]));
 return createLab({...options,photos});
}

export function pairGameQaPlugin(enabled) {
  if(!enabled)return null;
  const lab=createPairGameLab();
  return {name:'local-pair-game-qa',configureServer(server){
    server.middlewares.use('/__pair-lab',(req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(readFileSync(new URL('./pair-qa.html',import.meta.url),'utf8').replace('__PAIR_QA_GROUPS__',JSON.stringify(PAIR_QA_GROUPS)));});
    server.middlewares.use('/__pair-qa',async(req,res)=>{
      res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');
      if(!['GET','POST'].includes(req.method)){res.statusCode=405;res.end('{}');return;}
      try{
        let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>8192)throw new Error('요청이 너무 커요.');}
        const url=new URL(req.url,'http://localhost');
        const body=raw?JSON.parse(raw):null;
        res.end(JSON.stringify(lab.request(url.searchParams.get('role')||'a',body,req.method)));
      }catch(error){res.statusCode=error.status||400;res.end(JSON.stringify({error:error.message}));}
    });
  }};
}
