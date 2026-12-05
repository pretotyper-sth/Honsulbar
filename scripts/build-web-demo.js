import {build} from 'vite';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)),out=fileURLToPath(new URL('../../honsulbar-web-demo/dist/',import.meta.url));
await build({configFile:false,root,define:{'import.meta.env.VITE_QUICK_SEARCH_QA':'"1"','import.meta.env.VITE_WEB_DEMO':'"1"','import.meta.env.VITE_API_BASE':'""'},worker:{format:'es'},build:{outDir:out,emptyOutDir:true,rollupOptions:{input:{app:root+'index.html',demo:root+'demo.html'}}}});
const html=await readFile(out+'index.html','utf8');
await writeFile(out+'index.html',html.replace('<head>','<head><meta name="robots" content="noindex,nofollow"><script>if(!new URLSearchParams(location.search).has("qa"))location.replace("/demo.html")</script>'));
// Keep demo releases on the dedicated project; the old Sites host only redirects.
await writeFile(new URL('../../honsulbar-web-demo/vercel.json',import.meta.url),JSON.stringify({framework:null,buildCommand:'',installCommand:'',outputDirectory:'dist',rewrites:[{source:'/demo',destination:'/demo.html'}]},null,2)+'\n');
await writeFile(new URL('../../honsulbar-web-demo/.vercelignore',import.meta.url),'.git\n.openai\n.env*\n');
