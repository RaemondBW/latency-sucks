import { readFileSync, writeFileSync, rmSync } from 'node:fs'
const read = path => readFileSync(path, 'utf8')
const bundles = []
function inline(path) {
  if (!path.startsWith('./assets/')) throw Error('Unexpected asset path '+path)
  bundles.push('dist/'+path)
  return read('dist/'+path)
}
const licenses = ['three', ...['barlow-condensed','racing-sans-one','space-grotesk','ibm-plex-mono'].map(name=>'@fontsource/'+name)]
  .map(pkg=>pkg+'\n'+read('node_modules/'+pkg+'/LICENSE')).join('\n\n')
const html = read('dist/index.html')
  .replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_,path)=>'<script type="module">'+inline(path).replaceAll('</script','<\\/script')+'</script>')
  .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/, (_,path)=>'<style>'+inline(path)+'</style>')
if(bundles.length!==2) throw Error('Check bundled asset references')
writeFileSync('dist/index.html',html+'\n<!--\n'+licenses.replaceAll('-->','-- >')+'\n-->\n')
for(const file of bundles)rmSync(file)
