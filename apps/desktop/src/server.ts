import express, { Response } from 'express';
import fs from 'fs';
import http from 'http';
import net from 'net';
import os from 'os';
import path from 'path';

const OPENROOM_HOME = path.join(os.homedir(), '.openroom');
const LLM_CONFIG_FILE = path.join(OPENROOM_HOME, 'config.json');
const SESSIONS_DIR = path.join(OPENROOM_HOME, 'sessions');
const CHARACTERS_FILE = path.join(OPENROOM_HOME, 'characters.json');
const MODS_FILE = path.join(OPENROOM_HOME, 'mods.json');
const LOGS_DIR = path.join(OPENROOM_HOME, 'logs');

type CloseableServer = {
  close: () => Promise<void>;
  port: number;
  url: string;
};

function ensureDir(dirPath: string) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function sanitizeRelativePath(input: string): string {
  return input.replace(/[^a-zA-Z0-9_\-./]/g, '_').replace(/\.\./g, '');
}

function findAvailablePort(start = 43189): Promise<number> {
  return new Promise((resolve, reject) => {
    const tryPort = (port: number) => {
      const tester = net.createServer();
      tester.once('error', () => tryPort(port + 1));
      tester.once('listening', () => {
        tester.close(() => resolve(port));
      });
      tester.listen(port, '127.0.0.1');
    };

    try {
      tryPort(start);
    } catch (error) {
      reject(error);
    }
  });
}

function writeJsonResponse(res: Response, statusCode: number, body: unknown) {
  res.status(statusCode).type('application/json').send(JSON.stringify(body));
}

function readJsonFile(filePath: string): string {
  if (!fs.existsSync(filePath)) {
    return '{}';
  }
  return fs.readFileSync(filePath, 'utf-8');
}

function registerJsonFileRoute(app: express.Express, routePath: string, filePath: string) {
  app.get(routePath, (_req, res) => {
    try {
      res.type('application/json').send(readJsonFile(filePath));
    } catch (error) {
      writeJsonResponse(res, 500, { error: String(error) });
    }
  });

  app.post(routePath, express.text({ type: '*/*', limit: '10mb' }), (req, res) => {
    try {
      JSON.parse(req.body || '{}');
      ensureDir(path.dirname(filePath));
      fs.writeFileSync(filePath, req.body || '{}', 'utf-8');
      writeJsonResponse(res, 200, { ok: true });
    } catch (error) {
      writeJsonResponse(res, 500, { error: String(error) });
    }
  });
}

function registerSessionRoutes(app: express.Express) {
  app.get('/api/session-data', (req, res) => {
    const relPath = String(req.query.path || '');
    const action = String(req.query.action || '');

    if (!relPath) {
      writeJsonResponse(res, 400, { error: 'Missing path parameter' });
      return;
    }

    const safePath = sanitizeRelativePath(relPath);
    const filePath = path.join(SESSIONS_DIR, safePath);

    if (action === 'list') {
      try {
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isDirectory()) {
          writeJsonResponse(res, 200, { files: [], not_exists: !fs.existsSync(filePath) });
          return;
        }

        const files = fs.readdirSync(filePath, { withFileTypes: true }).map((entry) => {
          const entryPath = safePath ? `${safePath}/${entry.name}` : entry.name;
          const fullEntryPath = path.join(filePath, entry.name);
          return {
            path: entryPath,
            type: entry.isDirectory() ? 1 : 0,
            size: entry.isDirectory() ? 0 : fs.statSync(fullEntryPath).size,
          };
        });

        writeJsonResponse(res, 200, { files, not_exists: false });
      } catch (error) {
        writeJsonResponse(res, 500, { error: String(error) });
      }
      return;
    }

    try {
      if (!fs.existsSync(filePath)) {
        res.type('application/json').send('{}');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const binaryMimes: Record<string, string> = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.webp': 'image/webp',
        '.svg': 'image/svg+xml',
        '.mp4': 'video/mp4',
        '.webm': 'video/webm',
      };
      const mime = binaryMimes[ext];

      if (mime) {
        res.type(mime).send(fs.readFileSync(filePath));
        return;
      }

      res.type('application/json').send(fs.readFileSync(filePath, 'utf-8'));
    } catch (error) {
      writeJsonResponse(res, 500, { error: String(error) });
    }
  });

  app.post('/api/session-data', express.raw({ type: '*/*', limit: '100mb' }), (req, res) => {
    const relPath = String(req.query.path || '');

    if (!relPath) {
      writeJsonResponse(res, 400, { error: 'Missing path parameter' });
      return;
    }

    const safePath = sanitizeRelativePath(relPath);
    const filePath = path.join(SESSIONS_DIR, safePath);

    try {
      ensureDir(path.dirname(filePath));
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (
        contentType.startsWith('image/') ||
        contentType.startsWith('video/') ||
        contentType === 'application/octet-stream'
      ) {
        fs.writeFileSync(filePath, req.body as Buffer);
      } else {
        fs.writeFileSync(filePath, Buffer.from(req.body as Buffer).toString('utf-8'), 'utf-8');
      }
      writeJsonResponse(res, 200, { ok: true });
    } catch (error) {
      writeJsonResponse(res, 500, { error: String(error) });
    }
  });

  app.delete('/api/session-data', (req, res) => {
    const relPath = String(req.query.path || '');

    if (!relPath) {
      writeJsonResponse(res, 400, { error: 'Missing path parameter' });
      return;
    }

    const safePath = sanitizeRelativePath(relPath);
    const filePath = path.join(SESSIONS_DIR, safePath);

    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      writeJsonResponse(res, 200, { ok: true });
    } catch (error) {
      writeJsonResponse(res, 500, { error: String(error) });
    }
  });

  app.delete('/api/session-reset', (req, res) => {
    const relPath = String(req.query.path || '');

    if (!relPath) {
      writeJsonResponse(res, 400, { error: 'Missing path parameter' });
      return;
    }

    const safePath = sanitizeRelativePath(relPath);
    const filePath = path.join(SESSIONS_DIR, safePath);

    try {
      if (fs.existsSync(filePath)) {
        fs.rmSync(filePath, { recursive: true, force: true });
      }
      writeJsonResponse(res, 200, { ok: true });
    } catch (error) {
      writeJsonResponse(res, 500, { error: String(error) });
    }
  });
}

function registerLogRoute(app: express.Express) {
  app.post('/api/log', express.json({ limit: '5mb' }), (req, res) => {
    try {
      const body = req.body as {
        level?: string;
        tag?: string;
        args?: unknown[];
        ts?: number;
      };
      const ts = typeof body.ts === 'number' ? new Date(body.ts) : new Date();
      const line =
        `${ts.toISOString()} [${String(body.level || 'info').toUpperCase()}] ` +
        `[${String(body.tag || 'Desktop')}] ` +
        `${Array.isArray(body.args) ? body.args.map((item) => JSON.stringify(item)).join(' ') : ''}`;
      ensureDir(LOGS_DIR);
      fs.appendFileSync(path.join(LOGS_DIR, 'desktop.log'), `${line}\n`, 'utf-8');
      res.status(204).end();
    } catch {
      res.status(400).end();
    }
  });
}

function registerProxyRoute(app: express.Express) {
  app.post('/api/llm-proxy', express.raw({ type: '*/*', limit: '20mb' }), async (req, res) => {
    const targetUrl = String(req.header('x-llm-target-url') || '');

    if (!targetUrl) {
      writeJsonResponse(res, 400, { error: 'Missing X-LLM-Target-URL header' });
      return;
    }

    try {
      const headers: Record<string, string> = {};
      const skipKeys = new Set(['host', 'connection', 'content-length', 'x-llm-target-url']);

      for (const [key, value] of Object.entries(req.headers)) {
        if (!value || skipKeys.has(key)) {
          continue;
        }

        const normalizedValue = Array.isArray(value) ? value.join(',') : value;
        if (key.startsWith('x-custom-')) {
          headers[key.replace('x-custom-', '')] = normalizedValue;
        } else {
          headers[key] = normalizedValue;
        }
      }

      const response = await fetch(targetUrl, {
        method: req.method,
        headers,
        body: req.body ? new Uint8Array(req.body as Buffer) : undefined,
      });

      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));
      const body = Buffer.from(await response.arrayBuffer());
      res.send(body);
    } catch (error) {
      writeJsonResponse(res, 502, { error: error instanceof Error ? error.message : String(error) });
    }
  });
}

export async function startLocalServer(staticDir: string): Promise<CloseableServer> {
  const app = express();
  const port = await findAvailablePort();

  registerJsonFileRoute(app, '/api/llm-config', LLM_CONFIG_FILE);
  registerJsonFileRoute(app, '/api/characters', CHARACTERS_FILE);
  registerJsonFileRoute(app, '/api/mods', MODS_FILE);
  registerSessionRoutes(app);
  registerLogRoute(app);
  registerProxyRoute(app);

  app.use(express.static(staticDir));
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(staticDir, 'index.html'));
  });

  const server = http.createServer(app);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });

  return {
    port,
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      }),
  };
}
