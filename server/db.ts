import { type Db, MongoClient, ServerApiVersion } from 'mongodb';
import {
  DEFAULT_CANTEEN_MENU,
  DEFAULT_SETTINGS,
  DEFAULT_STATIONS,
} from '../src/data/defaults.ts';
import type {
  ActiveSession,
  CanteenItem,
  ClubSettings,
  CompletedTransaction,
  Station,
} from '../src/types/pos.ts';
import type { ValidatedPosState, ValidatedTransaction } from './validation.ts';

interface StationDoc extends Omit<Station, 'id'> {
  _id: string;
  id: string;
  order: number;
}

interface CanteenDoc extends Omit<CanteenItem, 'id'> {
  _id: string;
  id: string;
  order: number;
}

interface ActiveSessionDoc extends ActiveSession {
  _id: string;
}

interface TransactionDoc extends CompletedTransaction {
  _id: string;
}

interface SettingsDoc extends ClubSettings {
  _id: string;
  initialized: boolean;
  updatedAt: number;
}

const DEFAULT_DB_NAME = 'cue_console_pos';
const SETTINGS_DOC_ID = 'club_settings';

let clientPromise: Promise<MongoClient> | null = null;
let indexesEnsured = false;

export type AtlasHealthHint =
  | 'ok'
  | 'unconfigured'
  | 'invalid_uri'
  | 'angle_brackets'
  | 'parse_error'
  | 'auth_failed'
  | 'dns_srv_error'
  | 'network_blocked'
  | 'connection_error';

export function getMongoConfig(): {
  configured: boolean;
  rawPresent: boolean;
  hasAngleBrackets: boolean;
  uri: string;
  dbName: string;
} {
  const uri = (process.env.MONGODB_URI ?? '').trim();
  const dbName = (process.env.MONGODB_DB_NAME ?? DEFAULT_DB_NAME).trim() || DEFAULT_DB_NAME;
  const rawPresent = uri.length > 0;
  const isValidUri = uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
  const hasAngleBrackets = /<[^>]+>/.test(uri);
  return {
    configured: isValidUri,
    rawPresent,
    hasAngleBrackets,
    uri: isValidUri ? uri : '',
    dbName,
  };
}

export function sanitizeMongoError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unable to connect to MongoDB Atlas';
  // Strip any accidental credentials or connection URIs from error messages
  return raw
    .replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[redacted-uri]')
    .slice(0, 180);
}

function classifyMongoError(err: unknown, hasAngleBrackets: boolean): {
  hint: AtlasHealthHint;
  message: string;
} {
  const errName = err instanceof Error ? err.name.toLowerCase() : '';
  const safe = sanitizeMongoError(err);
  const lower = safe.toLowerCase();

  if (
    lower.includes('bad auth') ||
    lower.includes('authentication failed') ||
    lower.includes('auth failed')
  ) {
    return {
      hint: hasAngleBrackets ? 'angle_brackets' : 'auth_failed',
      message: hasAngleBrackets
        ? 'MongoDB Atlas authentication failed — remove the < and > angle brackets around your password in MONGODB_URI.'
        : 'MongoDB Atlas authentication failed — check your database username and password in MONGODB_URI.',
    };
  }

  if (
    errName.includes('parseerror') ||
    lower.includes('unescaped') ||
    lower.includes('invalid scheme') ||
    lower.includes('invalid connection string') ||
    lower.includes('must be url encoded') ||
    lower.includes('cannot parse')
  ) {
    return {
      hint: hasAngleBrackets ? 'angle_brackets' : 'parse_error',
      message: hasAngleBrackets
        ? 'Invalid MONGODB_URI format — remove the < and > angle brackets around your password.'
        : 'Invalid MONGODB_URI format — URL-encode any special characters (@, :, /, #, ?) in your password.',
    };
  }

  if (lower.includes('querysrv') || lower.includes('enotfound') || lower.includes('erefused')) {
    return {
      hint: 'dns_srv_error',
      message:
        'Could not resolve MongoDB Atlas SRV host — check the cluster hostname or use the standard mongodb:// connection string from Atlas.',
    };
  }

  if (
    lower.includes('ip') ||
    lower.includes('whitelist') ||
    lower.includes('server selection timed out') ||
    lower.includes('timed out') ||
    lower.includes('etimedout') ||
    lower.includes('econnrefused') ||
    lower.includes('tls') ||
    lower.includes('ssl') ||
    lower.includes('replicasetnoprimary') ||
    lower.includes('could not connect to any servers')
  ) {
    return {
      hint: 'network_blocked',
      message:
        'Could not reach MongoDB Atlas — make sure 0.0.0.0/0 is allowed in Atlas Network Access and the cluster is active.',
    };
  }

  return {
    hint: 'connection_error',
    message: safe,
  };
}

async function getConnectedClient(): Promise<MongoClient> {
  const { configured, uri } = getMongoConfig();
  if (!configured) {
    throw new Error('MONGODB_URI is not configured in server environment variables.');
  }

  if (!clientPromise) {
    const client = new MongoClient(uri, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });

    clientPromise = client.connect().catch((err) => {
      clientPromise = null;
      throw err;
    });
  }

  return clientPromise;
}

export async function getAtlasDb(): Promise<Db> {
  const client = await getConnectedClient();
  const { dbName } = getMongoConfig();
  const db = client.db(dbName);

  if (!indexesEnsured) {
    indexesEnsured = true;
    await Promise.all([
      db.collection<StationDoc>('stations').createIndex({ order: 1 }),
      db.collection<CanteenDoc>('canteen_menu').createIndex({ order: 1 }),
      db.collection<TransactionDoc>('transactions').createIndex({ completedAt: -1 }),
    ]).catch(() => {
      indexesEnsured = false;
    });
  }

  return db;
}

export async function checkAtlasHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  dbName: string;
  hint: AtlasHealthHint;
  message: string;
}> {
  const { configured, rawPresent, hasAngleBrackets, dbName } = getMongoConfig();
  if (!configured) {
    return {
      configured: false,
      connected: false,
      dbName,
      hint: rawPresent ? 'invalid_uri' : 'unconfigured',
      message: rawPresent
        ? 'MONGODB_URI must start with mongodb+srv:// or mongodb://'
        : 'Add MONGODB_URI in AI Studio Settings -> Secrets to enable MongoDB Atlas sync.',
    };
  }

  try {
    const db = await getAtlasDb();
    await db.command({ ping: 1 });
    return {
      configured: true,
      connected: true,
      dbName,
      hint: 'ok',
      message: `Connected to MongoDB Atlas (${dbName}).`,
    };
  } catch (err) {
    clientPromise = null;
    const classified = classifyMongoError(err, hasAngleBrackets);
    return {
      configured: true,
      connected: false,
      dbName,
      hint: classified.hint,
      message: classified.message,
    };
  }
}

export async function loadPosStateFromAtlas(): Promise<ValidatedPosState> {
  const db = await getAtlasDb();
  const settingsCol = db.collection<SettingsDoc>('settings');
  const stationsCol = db.collection<StationDoc>('stations');
  const canteenCol = db.collection<CanteenDoc>('canteen_menu');
  const sessionsCol = db.collection<ActiveSessionDoc>('active_sessions');
  const txCol = db.collection<TransactionDoc>('transactions');

  const existingSettings = await settingsCol.findOne({ _id: SETTINGS_DOC_ID });

  if (!existingSettings) {
    const now = Date.now();
    const initialState: ValidatedPosState = {
      stations: DEFAULT_STATIONS,
      canteenMenu: DEFAULT_CANTEEN_MENU,
      activeSessions: {},
      transactions: [],
      settings: DEFAULT_SETTINGS,
    };

    await Promise.all([
      settingsCol.replaceOne(
        { _id: SETTINGS_DOC_ID },
        {
          ...DEFAULT_SETTINGS,
          initialized: true,
          updatedAt: now,
        },
        { upsert: true },
      ),
      DEFAULT_STATIONS.length > 0
        ? stationsCol.bulkWrite(
            DEFAULT_STATIONS.map((station, index) => ({
              replaceOne: {
                filter: { _id: station.id },
                replacement: { _id: station.id, ...station, order: index },
                upsert: true,
              },
            })),
          )
        : Promise.resolve(),
      DEFAULT_CANTEEN_MENU.length > 0
        ? canteenCol.bulkWrite(
            DEFAULT_CANTEEN_MENU.map((item, index) => ({
              replaceOne: {
                filter: { _id: item.id },
                replacement: { _id: item.id, ...item, order: index },
                upsert: true,
              },
            })),
          )
        : Promise.resolve(),
    ]);

    return initialState;
  }

  const [stationDocs, canteenDocs, sessionDocs, txDocs] = await Promise.all([
    stationsCol.find({}).sort({ order: 1 }).toArray(),
    canteenCol.find({}).sort({ order: 1 }).toArray(),
    sessionsCol.find({}).toArray(),
    txCol.find({}).sort({ completedAt: -1 }).limit(5000).toArray(),
  ]);

  const stations: Station[] = stationDocs.map(({ _id: _omitId, order: _omitOrder, ...rest }) => rest);
  const canteenMenu: CanteenItem[] = canteenDocs.map(
    ({ _id: _omitId, order: _omitOrder, ...rest }) => rest,
  );

  const activeSessions: Record<string, ActiveSession> = {};
  for (const doc of sessionDocs) {
    const { _id: _omitId, ...session } = doc;
    activeSessions[session.stationId] = session;
  }

  const transactions: CompletedTransaction[] = txDocs.map(({ _id: _omitId, ...tx }) => tx);

  const settings: ClubSettings = {
    clubName: existingSettings.clubName ?? DEFAULT_SETTINGS.clubName,
    clubSubtitle: existingSettings.clubSubtitle ?? DEFAULT_SETTINGS.clubSubtitle,
    receiptFooter: existingSettings.receiptFooter ?? DEFAULT_SETTINGS.receiptFooter,
    roundingIncrement: existingSettings.roundingIncrement ?? DEFAULT_SETTINGS.roundingIncrement,
    nextReceiptSeq: existingSettings.nextReceiptSeq ?? DEFAULT_SETTINGS.nextReceiptSeq,
  };

  return {
    stations,
    canteenMenu,
    activeSessions,
    transactions,
    settings,
  };
}

export async function savePosStateToAtlas(state: ValidatedPosState): Promise<void> {
  const db = await getAtlasDb();
  const settingsCol = db.collection<SettingsDoc>('settings');
  const stationsCol = db.collection<StationDoc>('stations');
  const canteenCol = db.collection<CanteenDoc>('canteen_menu');
  const sessionsCol = db.collection<ActiveSessionDoc>('active_sessions');
  const txCol = db.collection<TransactionDoc>('transactions');

  const stationIds = state.stations.map((s) => s.id);
  const canteenIds = state.canteenMenu.map((item) => item.id);
  const activeStationIds = Object.keys(state.activeSessions);
  const txIds = state.transactions.map((tx) => tx.id);

  await Promise.all([
    settingsCol.replaceOne(
      { _id: SETTINGS_DOC_ID },
      {
        clubName: state.settings.clubName,
        clubSubtitle: state.settings.clubSubtitle,
        receiptFooter: state.settings.receiptFooter,
        roundingIncrement: state.settings.roundingIncrement,
        nextReceiptSeq: state.settings.nextReceiptSeq,
        initialized: true,
        updatedAt: Date.now(),
      },
      { upsert: true },
    ),

    // Sync stations collection
    (async () => {
      if (state.stations.length > 0) {
        await stationsCol.bulkWrite(
          state.stations.map((station, index) => ({
            replaceOne: {
              filter: { _id: station.id },
              replacement: { _id: station.id, ...station, order: index },
              upsert: true,
            },
          })),
        );
      }
      await stationsCol.deleteMany({ _id: { $nin: stationIds } });
    })(),

    // Sync canteen_menu collection
    (async () => {
      if (state.canteenMenu.length > 0) {
        await canteenCol.bulkWrite(
          state.canteenMenu.map((item, index) => ({
            replaceOne: {
              filter: { _id: item.id },
              replacement: { _id: item.id, ...item, order: index },
              upsert: true,
            },
          })),
        );
      }
      await canteenCol.deleteMany({ _id: { $nin: canteenIds } });
    })(),

    // Sync active_sessions collection
    (async () => {
      const entries = Object.values(state.activeSessions);
      if (entries.length > 0) {
        await sessionsCol.bulkWrite(
          entries.map((session) => ({
            replaceOne: {
              filter: { _id: session.stationId },
              replacement: { _id: session.stationId, ...session },
              upsert: true,
            },
          })),
        );
      }
      await sessionsCol.deleteMany({ _id: { $nin: activeStationIds } });
    })(),

    // Sync transactions collection
    (async () => {
      if (state.transactions.length > 0) {
        await txCol.bulkWrite(
          state.transactions.map((tx) => ({
            replaceOne: {
              filter: { _id: tx.id },
              replacement: { _id: tx.id, ...tx },
              upsert: true,
            },
          })),
        );
      }
      await txCol.deleteMany({ _id: { $nin: txIds } });
    })(),
  ]);
}

export async function recordTransactionInAtlas(
  tx: ValidatedTransaction,
  nextReceiptSeq: number,
): Promise<void> {
  const db = await getAtlasDb();
  const settingsCol = db.collection<SettingsDoc>('settings');
  const sessionsCol = db.collection<ActiveSessionDoc>('active_sessions');
  const txCol = db.collection<TransactionDoc>('transactions');

  await Promise.all([
    txCol.replaceOne({ _id: tx.id }, { ...tx }, { upsert: true }),
    sessionsCol.deleteOne({ _id: tx.stationId }),
    settingsCol.updateOne(
      { _id: SETTINGS_DOC_ID },
      {
        $set: {
          nextReceiptSeq,
          initialized: true,
          updatedAt: Date.now(),
        },
      },
      { upsert: true },
    ),
  ]);
}
