import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const publicDir = new URL('./public/',import.meta.url)
const worker = readFileSync(new URL('./offline-worker.js',import.meta.url),'utf8')

export default defineConfig({
  plugins:[{
    name:'systemcraft-offline',
    apply:'build',
    enforce:'post',
    generateBundle(_,bundle) {
      const files = readdirSync(publicDir,{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile())
      const staticFiles = files.map(entry=>`${entry.parentPath}/${entry.name}`).sort()
      const hash = createHash('sha256').update(worker)
      for (const name of staticFiles) hash.update(readFileSync(name))
      for (const [name,entry] of Object.entries(bundle).sort(([a],[b])=>a.localeCompare(b))) {
        hash.update(name).update(entry.type==='asset'?entry.source:entry.code)
      }
      const buildFiles = [...Object.keys(bundle),...staticFiles.map(name=>name.slice(publicDir.pathname.length))].sort()
      this.emitFile({type:'asset',fileName:'sw.js',source:`const buildId=${JSON.stringify(hash.digest('hex').slice(0,16))};\nconst buildFiles=${JSON.stringify(buildFiles)};\n${worker}`})
    },
  }],
})
