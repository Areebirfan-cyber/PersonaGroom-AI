import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import type {IncomingMessage, ServerResponse} from 'http';
import {defineConfig, loadEnv, type Connect} from 'vite';
import {
  handleChatFallbackProxy,
  handleCloudflareImageProxy,
  handlePixabayProxy,
  type ProxyEnv,
} from './server/proxyRoutes.ts';

function readJsonBody(req: IncomingMessage): Promise<Record<string, any>> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res: ServerResponse, status: number, body: Record<string, any>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function attachProxyMiddlewares(middlewares: Connect.Server, env: ProxyEnv) {
  middlewares.use(async (req, res, next) => {
    const urlPath = (req.url || '').split('?')[0];
    if (req.method !== 'POST') return next();
    if (urlPath === '/api/chat/fallback') {
      const body = await readJsonBody(req);
      const result = await handleChatFallbackProxy(body, env);
      return sendJson(res, result.status, result.body);
    }
    if (urlPath === '/api/cloudflare/ai') {
      const body = await readJsonBody(req);
      const result = await handleCloudflareImageProxy(body, env);
      return sendJson(res, result.status, result.body);
    }
    if (urlPath === '/api/pixabay') {
      const body = await readJsonBody(req);
      const result = await handlePixabayProxy(body, env);
      return sendJson(res, result.status, result.body);
    }
    return next();
  });
}

export default defineConfig(({mode}) => {
  const mergedEnv: ProxyEnv = {...loadEnv(mode, process.cwd(), ''), ...process.env};
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'personagroom-api-proxies',
        configureServer(server) {
          attachProxyMiddlewares(server.middlewares, mergedEnv);
        },
        configurePreviewServer(server) {
          attachProxyMiddlewares(server.middlewares, mergedEnv);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
