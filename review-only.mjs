import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

if (process.env.CONTEXT !== 'deploy-preview') throw Error('Preview only');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
  ['PATH','HOME','LANG','CI','NODE_OPTIONS','TZ','TMPDIR','CONTEXT'].includes(k)));
execFileSync('npm',['run','build'], {stdio:'inherit',env});
const guard = `<meta name="robots" content="noindex,nofollow,noarchive"><script>
(function(){
  function block(e){e.preventDefault();e.stopImmediatePropagation()}
  window.addEventListener('submit',block,true);
  window.addEventListener('click',function(e){
    var a=e.target.closest && e.target.closest('a[href]');
    if(a && (a.origin!==location.origin || a.pathname.indexOf('/.netlify/')===0))block(e);
  },true);
  window.addEventListener('DOMContentLoaded',function(){
    document.querySelectorAll('form input,form select,form textarea,form button[type=submit]').forEach(function(el){el.disabled=true});
    document.querySelectorAll('a[href]').forEach(function(a){if(a.origin!==location.origin){a.removeAttribute('href');a.setAttribute('aria-disabled','true')}});
  });
})();
</script>`;
function clean(folder){
 for (const file of readdirSync(folder,{withFileTypes:true})){
  const path=join(folder,file.name);
  if(file.isDirectory()){clean(path);continue}
  if(/^(debug-sms-v2\.html|gallery(_preview)?\.html|sitemap.*\.xml|llms.txt|.*\.map)$/i.test(file.name)){rmSync(path);continue}
  if(!path.endsWith('.html'))continue;
  let html=readFileSync(path,'utf8')
   .replace(/<meta\b[^>]*name=["']robots["'][^>]*>/gi,'')
   .replace(/<link\b[^>]*rel=["'](?:dns-prefetch|preconnect)["'][^>]*>/gi,'')
   .replace(/<form\b/gi,'<form inert')
   .replace(/\s(?:data-netlify|netlify)(?:="true")?(?=[\s>])/gi,'')
   .replace(/(<a\s[^>]*?href=["'])https:\/\/(?:www\.)?groupenettoyageempire\.com\//gi,'$1/')
   .replace(/<head(\s[^>]*)?>/i,m=>m+guard);
  if(!html.includes(guard))html=html.replace(/^(\s*(?:<!doctype[^>]*>)?\s*(?:<html[^>]*>)?)/i, m=>m+guard);
  if(!html.includes(guard))throw Error('Missing preview guard '+path);
  writeFileSync(path,html);
 }
}
clean('dist');
for(const path of ['dist/index.html','dist/en/index.html']){
 if(!existsSync(path)||!readFileSync(path,'utf8').includes(guard))throw Error('Missing protected home '+path);
}
writeFileSync('dist/robots.txt','User-agent: *\nDisallow: /\n');
console.log('Static FR and EN preview ready');
