import { defineConfig } from 'vite';
import path from 'node:path';
import { loadConcorsi } from './src/loader';

const VIRTUAL_ID = 'virtual:concorsi';
const RESOLVED_ID = '\0' + VIRTUAL_ID;
const CONCORSI_DIR = path.resolve(__dirname, 'concorsi');

// Legge i file YAML in concorsi/, li valida e li espone come modulo `virtual:concorsi`.
// Se una domanda non è valida la build si ferma con l'elenco degli errori.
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
      configureServer(server) {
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
