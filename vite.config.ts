import { defineConfig } from 'vite';
import path from 'node:path';
import { loadConcorsi } from './src/loader';

const VIRTUAL_ID = 'virtual:concorsi';
const RESOLVED_ID = '\0' + VIRTUAL_ID;
const CONCORSI_DIR = path.resolve(__dirname, 'concorsi');

// Legge i file YAML e Markdown in concorsi/, li valida e li espone come modulo `virtual:concorsi`.
// Se un contenuto non è valido la build si ferma con l'elenco degli errori.
// Pubblica anche, per ogni concorso, tutte le schede in un unico file scaricabile: /schede/<id>.md
const percorsoEsportazione = (id: string) => `schede/${id}.md`;

export default defineConfig({
  plugins: [
    {
      name: 'concorsi-yaml',
      resolveId(id) {
        return id === VIRTUAL_ID ? RESOLVED_ID : undefined;
      },
      load(id) {
        if (id !== RESOLVED_ID) return undefined;
        const concorsi = loadConcorsi(CONCORSI_DIR);
        for (const file of concorsi.files) this.addWatchFile(file);
        return `export default ${JSON.stringify(concorsi.data)};`;
      },
      generateBundle() {
        for (const e of loadConcorsi(CONCORSI_DIR).esportazioni) {
          this.emitFile({ type: 'asset', fileName: percorsoEsportazione(e.id), source: e.markdown });
        }
      },
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const e = loadConcorsi(CONCORSI_DIR).esportazioni.find((x) => req.url === '/' + percorsoEsportazione(x.id));
          if (!e) return next();
          res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
          res.end(e.markdown);
        });
        server.watcher.add(CONCORSI_DIR);
        server.watcher.on('change', (file) => {
          if (!file.startsWith(CONCORSI_DIR)) return;
          const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
          if (mod) server.moduleGraph.invalidateModule(mod);
          server.ws.send({ type: 'full-reload' });
        });
      },
    },
  ],
});
