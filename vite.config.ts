import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
if (process.argv.includes('build')) {
  process.env.NODE_ENV = 'production';
}

function buildStaticHtml(hasCssFile: boolean): string {
  const raw = fs.readFileSync(path.resolve(rootDir, 'app.html'), 'utf8');
  let html = raw
    .replace(
      '<script src="./site-assets/xlsx.min.js"></script>',
      '<script defer src="./site-assets/xlsx.min.js"></script>'
    )
    .replace(
      '<script src="./site-assets/history-data.js"></script>',
      '<script defer src="./site-assets/history-data.js"></script>'
    )
    .replace(
      '<script type="module" src="/src/main.tsx"></script>',
      '<script defer src="./site-assets/iassign-app.js"></script>'
    );
  if (hasCssFile) {
    html = html.replace(
      '</head>',
      '    <link rel="stylesheet" href="./site-assets/app.css" />\n  </head>'
    );
  }
  return html;
}

export default defineConfig(() => {
  return {
    base: './',
    build: {
      minify: 'esbuild',
      assetsDir: 'site-assets',
      chunkSizeWarningLimit: 4000,
      rollupOptions: {
        input: path.resolve(rootDir, 'app.html'),
        output: {
          format: 'iife',
          name: 'iAssignApp',
          entryFileNames: 'site-assets/iassign-app.js',
          chunkFileNames: 'site-assets/chunk-[name].js',
          assetFileNames: (assetInfo) => {
            if (assetInfo.name && assetInfo.name.endsWith('.css')) {
              return 'site-assets/app.css';
            }
            return 'site-assets/[name][extname]';
          },
        },
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      // Serve app.html in Vite dev server when requesting / or /index.html
      // so root index.html stays a ready-to-publish static HTML build for GitHub branch main.
      {
        name: 'serve-vite-entry-in-dev',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            const urlPath = req.url?.split('?')[0];
            if (urlPath === '/' || urlPath === '/index.html') {
              try {
                const entryPath = path.resolve(rootDir, 'app.html');
                const rawHtml = fs.readFileSync(entryPath, 'utf8');
                const html = await server.transformIndexHtml(req.url || '/', rawHtml);
                res.statusCode = 200;
                res.setHeader('Content-Type', 'text/html');
                res.end(html);
                return;
              } catch (err) {
                next(err);
                return;
              }
            }
            next();
          });
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Emits classic non-module static HTML (works on file:// locally AND GitHub Pages branch main)
      // into both dist/ and project root.
      {
        name: 'emit-main-branch-static-site',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const builtAppHtml = path.resolve(distDir, 'app.html');
          if (fs.existsSync(builtAppHtml)) {
            fs.rmSync(builtAppHtml);
          }

          const hasCssFile = fs.existsSync(path.resolve(distDir, 'site-assets/app.css'));
          const staticHtml = buildStaticHtml(hasCssFile);

          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.resolve(distDir, 'index.html'), staticHtml, 'utf8');
            fs.writeFileSync(path.resolve(distDir, '404.html'), staticHtml, 'utf8');
            fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
          }

          fs.writeFileSync(path.resolve(rootDir, 'index.html'), staticHtml, 'utf8');
          fs.writeFileSync(path.resolve(rootDir, '404.html'), staticHtml, 'utf8');
          fs.writeFileSync(path.resolve(rootDir, '.nojekyll'), '');

          const distSiteAssets = path.resolve(distDir, 'site-assets');
          const rootSiteAssets = path.resolve(rootDir, 'site-assets');
          fs.mkdirSync(rootSiteAssets, {recursive: true});
          for (const legacyName of ['app.js', 'shiftflow-app.js']) {
            const legacyPath = path.resolve(rootSiteAssets, legacyName);
            if (fs.existsSync(legacyPath)) {
              fs.rmSync(legacyPath, {force: true});
            }
          }
          if (fs.existsSync(distSiteAssets)) {
            fs.cpSync(distSiteAssets, rootSiteAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
