import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const here = import.meta.dirname;
const root = resolve(here, '../..');
const out = join(root, 'dist/tencent');
const www = join(out, 'www');
mkdirSync(www, { recursive: true });
const common = {
    absWorkingDir: root, bundle: true, logLevel: 'warning', target: 'es2022',
    define: { 'process.env.NODE_ENV': '"production"' },
};
await build({
    ...common, entryPoints: [join(here, 'server.mjs')], outfile: join(out, 'server.mjs'),
    format: 'esm', platform: 'node',
    plugins: [{
        name: 'sqlite',
        setup(ctx) {
            ctx.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: join(here, 'sqlite.mjs') }));
        },
    }],
});
cpSync(join(root, 'public'), www, { recursive: true });
cpSync(join(root, 'drizzle/0000_parallel_alex_power.sql'), join(out, 'schema.sql'));
for (const file of ['init.mjs', 'backup.py', 'nginx.conf', 'wmm.service',
    'wmm-backup.service', 'wmm-backup.timer', 'wmm-cert.service', 'wmm-cert.timer']) {
    cpSync(join(here, file), join(out, file));
}
const client = await build({
    ...common,
    stdin: {
        contents: "import {createRoot} from 'react-dom/client';import Page from './app/page';createRoot(document.getElementById('app')).render(<Page/>);",
        resolveDir: root, loader: 'tsx',
    },
    write: false, platform: 'browser', jsx: 'automatic', minify: true, legalComments: 'inline',
});
function emit(data, ext) {
    const path = 'game-' + createHash('sha256').update(data).digest('hex').slice(0, 16) + '.' + ext;
    writeFileSync(join(www, path), data);
    return '/' + path;
}
const js = emit(client.outputFiles[0].contents, 'js');
const styles = ['globals', 'modes', 'city', 'desk', 'development'].map(name =>
    readFileSync(join(root, 'app', name + '.css'), 'utf8')
        .replace(/@import url\('https:\/\/fonts\.googleapis\.com[^']+'\);/g, ''));
const css = emit(styles.join('\n'), 'css');
writeFileSync(join(www, 'index.html'), `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Where's My Money?</title><meta name="description" content="经营建筑公司，参与多人竞标、回款挑战，或带自己的公司穿越历史危机。"><link rel="icon" type="image/png" sizes="64x64" href="/wmm-64.png"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"><meta property="og:type" content="website"><meta property="og:title" content="Where's My Money?"><meta property="og:description" content="Run a construction firm solo or with friends. Win bids, manage debt and keep the cash flowing."><meta property="og:image" content="https://whereismymoney.games/wmm-icon.png"><meta property="og:image:alt" content="A green banknote folded into an M with a question mark"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="Where's My Money?"><meta name="twitter:description" content="Run a construction firm solo or with friends. Win bids, manage debt and keep the cash flowing."><meta name="twitter:image" content="https://whereismymoney.games/wmm-icon.png"><link rel="stylesheet" href="${css}"><script defer src="${js}"></script></head><body><div id="app"></div></body></html>`);
console.log('Built dist/tencent', js, css);
