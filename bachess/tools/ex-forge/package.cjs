// Bundle the PC-only pixel lab for file:// use. No external requests or service worker.
const {readFileSync:read,writeFileSync:write,mkdirSync, readdirSync} = require('node:fs');
const {resolve,join}=require('node:path');
const {buildSync}=require('esbuild');
const base=resolve(__dirname,'../../public');
const out=resolve(process.argv[2]);
mkdirSync(out,{recursive:true});
const files={motions:JSON.parse(read(join(base,'ex-pixel/motions.json'),'utf8'))};
for(const sub of ['','actors/','basic/'])for (const name of readdirSync(join(base,'ex-pixel',sub))) {
  if(name.endsWith('.png'))files[sub+name]='data:image/png;base64,'+read(join(base,'ex-pixel',sub,name)).toString('base64');
}
for(const name of readdirSync(join(base,'ex-pixel/whole'),{recursive:true})) {
  if(name.endsWith('.webp'))files['whole/'+name.replaceAll('\\','/')]='data:image/webp;base64,'+read(join(base,'ex-pixel/whole',name)).toString('base64');
}
const js=buildSync({absWorkingDir:base,entryPoints:['js/ex-lab.js'],bundle:true,format:'iife',minify:true,write:false}).outputFiles[0].text;
const html=read(join(base,'ex-lab.html'),'utf8')
 .replace('<link rel="stylesheet" href="css/ex-lab.css">',()=>'<style>'+read(join(base,'css/ex-lab.css'),'utf8')+'</style>')
 .replace('<script type="module" src="js/ex-lab.js"></script>',()=>'<script>globalThis.EX_PIXEL_FILES='+JSON.stringify(files)+';'+js+'</script>');
write(join(out,'EX-Pixel.html'),html);
