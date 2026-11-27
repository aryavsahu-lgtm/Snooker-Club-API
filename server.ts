import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type AuthenticatedRequest,
  AuthLoginSchema,
  AuthRegisterSchema,
  checkLoginRateLimit,
  checkRegisterRateLimit,
  clearLoginRateLimit,
  getAuthStatus,
  issueSessionToken,
  registerUserAccount,
  requireAuth,
  revokeSessionToken,
  verifyCredentials,
  verifySessionToken,
} from './server/auth.ts';
import {
  checkAtlasHealth,
  getMongoConfig,
  loadPosStateFromAtlas,
  recordTransactionInAtlas,
  sanitizeMongoError,
  savePosStateToAtlas,
} from './server/db.ts';
import {
  PosStateSchema,
  RecordTransactionRequestSchema,
} from './server/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const originHeader = req.get('origin');
  if (!originHeader) {
    next();
    return;
  }

  const forwardedHost = (req.get('x-forwarded-host') ?? '').split(',')[0]?.trim() ?? '';
  const directHost = (req.get('host') ?? '').trim();
  try {
    const parsedOrigin = new URL(originHeader);
    if (
      (forwardedHost && parsedOrigin.host === forwardedHost) ||
      (directHost && parsedOrigin.host === directHost)
    ) {
      next();
      return;
    }
  } catch {
    // Malformed Origin header falls through to 403
  }

  res.status(403).json({ error: 'Cross-origin write rejected' });
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // --- Health & Authentication Routes ---

  app.get('/api/health', async (_req: Request, res: Response) => {
    const atlas = await checkAtlasHealth();
    res.json({
      status: 'ok',
      atlas: {
        configured: atlas.configured,
        connected: atlas.connected,
        hint: atlas.hint,
      },
    });
  });

  app.get('/api/auth/status', async (_req: Request, res: Response) => {
    const status = await getAuthStatus();
    res.json(status);
  });

  app.post('/api/auth/register', verifySameOrigin, async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    const limit = checkRegisterRateLimit(clientIp);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many account creation attempts. Try again in ${limit.retryAfterSeconds ?? 60}s.`,
      });
      return;
    }

    const parsed = AuthRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid account details',
      });
      return;
    }

    const result = await registerUserAccount(
      parsed.data.fullName,
      parsed.data.username,
      parsed.data.password,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({
      ok: true,
      username: result.username,
      fullName: result.fullName,
      role: result.role,
    });
  });

  app.post('/api/auth/login', verifySameOrigin, async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    const limit = checkLoginRateLimit(clientIp);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Too many login attempts. Try again in ${limit.retryAfterSeconds ?? 60}s.`,
      });
      return;
    }

    const parsed = AuthLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Username and password are required',
      });
      return;
    }

    const verified = await verifyCredentials(parsed.data.username, parsed.data.password);
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }

    clearLoginRateLimit(clientIp);
    const session = issueSessionToken({
      username: verified.username,
      fullName: verified.fullName,
      role: verified.role,
    });
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      username: verified.username,
      fullName: verified.fullName,
      role: verified.role,
    });
  });

  app.post('/api/auth/logout', verifySameOrigin, (req: Request, res: Response) => {
    const authHeader = req.get('authorization') ?? '';
    if (authHeader.startsWith('Bearer ')) {
      const payload = verifySessionToken(authHeader.slice('Bearer '.length).trim());
      if (payload) {
        revokeSessionToken(payload.jti, payload.exp);
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      authenticated: true,
      username: req.authUser?.username ?? 'admin',
      fullName: req.authUser?.fullName ?? 'Staff',
      role: req.authUser?.role ?? 'staff',
    });
  });

  // --- Protected POS & MongoDB Atlas Routes ---

  // Health & MongoDB Atlas connection status (requires authentication)
  app.get('/api/pos/health', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
    const status = await checkAtlasHealth();
    res.json(status);
  });

  // Load POS floor, menu, active sessions, transactions, and settings from Atlas
  app.get('/api/pos/state', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
    const { configured, dbName } = getMongoConfig();
    if (!configured) {
      res.json({
        configured: false,
        connected: false,
        dbName,
        state: null,
        message: 'MONGODB_URI is not configured yet.',
      });
      return;
    }

    try {
      const state = await loadPosStateFromAtlas();
      res.json({
        configured: true,
        connected: true,
        dbName,
        state,
      });
    } catch (err) {
      res.status(503).json({
        configured: true,
        connected: false,
        dbName,
        state: null,
        error: sanitizeMongoError(err),
      });
    }
  });

  // Persist validated POS state across MongoDB Atlas collections
  app.put(
    '/api/pos/state',
    verifySameOrigin,
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const { configured, dbName } = getMongoConfig();
      if (!configured) {
        res.status(503).json({
          configured: false,
          connected: false,
          dbName,
          error: 'MONGODB_URI is not configured yet.',
        });
        return;
      }

      const parsed = PosStateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid POS state payload',
        });
        return;
      }

      try {
        await savePosStateToAtlas(parsed.data);
        res.json({
          ok: true,
          connected: true,
          dbName,
          syncedAt: Date.now(),
        });
      } catch (err) {
        res.status(503).json({
          ok: false,
          connected: false,
          dbName,
          error: sanitizeMongoError(err),
        });
      }
    },
  );

  // Immediately persist a settled receipt transaction and close its active session
  app.post(
    '/api/pos/transactions',
    verifySameOrigin,
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const { configured, dbName } = getMongoConfig();
      if (!configured) {
        res.status(503).json({
          configured: false,
          connected: false,
          dbName,
          error: 'MONGODB_URI is not configured yet.',
        });
        return;
      }

      const parsed = RecordTransactionRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid transaction payload',
        });
        return;
      }

      try {
        await recordTransactionInAtlas(
          parsed.data.transaction,
          parsed.data.nextReceiptSeq,
        );
        res.json({
          ok: true,
          connected: true,
          dbName,
          syncedAt: Date.now(),
        });
      } catch (err) {
        res.status(503).json({
          ok: false,
          connected: false,
          dbName,
          error: sanitizeMongoError(err),
        });
      }
    },
  );

  // Mount Vite middleware in dev or serve built SPA in production
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs') || id.includes('@vite/client')) {
                  return {
                    code: code
                      .replace(
                        'await wsTransport.connect(handlers);',
                        'return; // HMR WebSocket disabled by DISABLE_HMR',
                      )
                      .replace('await wsTransport.disconnect();', 'return;')
                      .replace('wsTransport.send(data);', 'return;'),
                    map: null,
                  };
                }
                return null;
              },
            },
          ]
        : [],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    const { configured, dbName } = getMongoConfig();
    console.log(
      `Cue & Console POS server listening on http://0.0.0.0:${PORT} (MongoDB Atlas: ${
        configured ? `configured [${dbName}]` : 'awaiting MONGODB_URI secret'
      })`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', sanitizeMongoError(err));
  process.exit(1);
});
