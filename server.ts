import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, {type NextFunction, type Request, type Response} from 'express';
import multer from 'multer';
import {createServer as createViteServer} from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const SERMONS_MEDIA_DIR = path.resolve(UPLOADS_DIR, 'sermons');
const COVERS_DIR = path.resolve(UPLOADS_DIR, 'covers');
const SERMONS_DB_PATH = path.resolve(DATA_DIR, 'sermons.json');
const ADMIN_AUTH_PATH = path.resolve(DATA_DIR, 'admin.json');
const SERVICES_DB_PATH = path.resolve(DATA_DIR, 'services.json');

export interface ChurchServiceScheduleItem {
  id: string;
  name: string;
  day: string;
  time: string;
  description?: string;
  isMidweek?: boolean;
}

export interface ChurchServicesConfig {
  headline: string;
  notice?: string;
  services: ChurchServiceScheduleItem[];
  updatedAt: string;
}

const DEFAULT_CHURCH_SERVICES: ChurchServicesConfig = {
  headline: 'Days of Service',
  notice: 'Join us in person or stream our live worship and teachings throughout the week.',
  services: [
    {
      id: 'service-sun-main',
      name: 'Sunday Celebration Worship',
      day: 'Sundays',
      time: '9:00 AM & 11:00 AM',
      description: 'Congregational worship, preaching, and youth ministry',
      isMidweek: false,
    },
    {
      id: 'service-wed-midweek',
      name: 'Midweek Bible Study & Faith Clinic',
      day: 'Wednesdays',
      time: '6:30 PM',
      description: 'Scripture exposition, interactive teaching, and prayer',
      isMidweek: true,
    },
    {
      id: 'service-fri-prayer',
      name: 'Friday Deliverance & Prayer Vigil',
      day: 'Fridays',
      time: '7:00 PM',
      description: 'Intercessory prayer and spiritual renewal',
      isMidweek: true,
    },
  ],
  updatedAt: new Date().toISOString(),
};

function readChurchServices(): ChurchServicesConfig {
  try {
    if (!fs.existsSync(SERVICES_DB_PATH)) {
      fs.writeFileSync(SERVICES_DB_PATH, JSON.stringify(DEFAULT_CHURCH_SERVICES, null, 2), 'utf8');
      return DEFAULT_CHURCH_SERVICES;
    }
    const raw = fs.readFileSync(SERVICES_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.services) && parsed.services.length > 0) {
      return parsed;
    }
    return DEFAULT_CHURCH_SERVICES;
  } catch (err) {
    console.error('Failed to read church services config:', err);
    return DEFAULT_CHURCH_SERVICES;
  }
}

function writeChurchServices(config: ChurchServicesConfig): void {
  fs.writeFileSync(SERVICES_DB_PATH, JSON.stringify(config, null, 2), 'utf8');
}

for (const dir of [DATA_DIR, UPLOADS_DIR, SERMONS_MEDIA_DIR, COVERS_DIR]) {
  fs.mkdirSync(dir, {recursive: true});
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export interface SermonRecord {
  id: string;
  title: string;
  speaker: string;
  series: string;
  scripture: string;
  datePreached: string;
  durationSeconds: number;
  mediaType: 'audio' | 'video';
  mediaFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  coverUrl: string;
  summary: string;
  notes: string[];
  streams: number;
  downloads: number;
  featured?: boolean;
  published?: boolean;
  createdAt: string;
}

interface AdminCredentialStore {
  salt: string;
  hash: string;
  claimedAt: string;
}

function getContentTypeForExtension(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.mp3':
      return 'audio/mpeg';
    case '.wav':
      return 'audio/wav';
    case '.m4a':
      return 'audio/mp4';
    case '.aac':
      return 'audio/aac';
    case '.ogg':
      return 'audio/ogg';
    case '.flac':
      return 'audio/flac';
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.mov':
      return 'video/quicktime';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    default:
      return 'application/octet-stream';
  }
}

function synthesizeWarmSermonWav(
  targetPath: string,
  durationSeconds: number,
  frequencies: number[],
): number {
  const sampleRate = 22050;
  const numChannels = 1;
  const bitsPerSample = 16;
  const totalSamples = Math.floor(sampleRate * durationSeconds);
  const dataSize = totalSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const progress = t / durationSeconds;
    const fadeIn = Math.min(1, t / 1.5);
    const fadeOut = Math.min(1, (durationSeconds - t) / 2.0);
    const env = fadeIn * fadeOut;

    // Gentle breathing chord progression across the duration
    const chordPhase = Math.floor(progress * frequencies.length) % frequencies.length;
    const root = frequencies[chordPhase];
    const fifth = root * 1.498;
    const octave = root * 2.0;

    const swell = 0.55 + 0.45 * Math.sin(2 * Math.PI * 0.12 * t);
    const sampleVal =
      (Math.sin(2 * Math.PI * root * t) * 0.45 +
        Math.sin(2 * Math.PI * fifth * t) * 0.3 +
        Math.sin(2 * Math.PI * octave * t) * 0.15) *
      swell *
      env *
      0.26;

    const intSample = Math.max(-32767, Math.min(32767, Math.floor(sampleVal * 32767)));
    buffer.writeInt16LE(intSample, 44 + i * 2);
  }

  fs.writeFileSync(targetPath, buffer);
  return buffer.length;
}

function seedInitialSermonsIfMissing(): void {
  if (fs.existsSync(SERMONS_DB_PATH)) {
    return;
  }

  const seeds: Array<Omit<SermonRecord, 'fileSizeBytes'> & {chord: number[]}> = [
    {
      id: 'sermon-light-in-the-quiet',
      title: 'Abiding Light in an Anxious Season',
      speaker: 'Pastor Nathaniel Brooks',
      series: 'Gospel of John',
      scripture: 'John 15:1-11',
      datePreached: '2026-11-29',
      durationSeconds: 42,
      mediaType: 'audio',
      mediaFilename: 'abiding-light-john-15.wav',
      mimeType: 'audio/wav',
      coverUrl: '/src/assets/images/sermon_hero_sanctuary_1796378846067.jpg',
      summary:
        'A Sunday morning reflection on remaining rooted in Christ when daily schedules and cultural noise pull our attention outward.',
      notes: [
        'Abiding is not passive waiting; it is deliberate daily communion.',
        'Pruning removes distractions rather than diminishing true fruitfulness.',
        'Joy is the natural byproduct of staying connected to the Vine.',
      ],
      streams: 184,
      downloads: 96,
      createdAt: '2026-11-29T16:30:00.000Z',
      chord: [220, 246.94, 261.63, 196],
    },
    {
      id: 'sermon-shepherd-of-the-valley',
      title: 'The Shepherd Who Walks the Valley',
      speaker: 'Pastor Nathaniel Brooks',
      series: 'Psalms of Ascent & Prayer',
      scripture: 'Psalm 23:1-6',
      datePreached: '2026-11-22',
      durationSeconds: 38,
      mediaType: 'audio',
      mediaFilename: 'shepherd-of-the-valley-psalm-23.wav',
      mimeType: 'audio/wav',
      coverUrl: '/src/assets/images/series_psalms_prayer_1796378847439.jpg',
      summary:
        'Walking verse by verse through David’s psalm of trust, discovering how God’s presence turns shadowed valleys into places of steady guidance.',
      notes: [
        'Still waters require leading; the Shepherd goes ahead of the flock.',
        'Comfort comes from companionship, not the absence of valleys.',
        'Goodness and mercy actively pursue the believer through every season.',
      ],
      streams: 241,
      downloads: 132,
      createdAt: '2026-11-22T16:15:00.000Z',
      chord: [196, 220, 246.94, 293.66],
    },
    {
      id: 'sermon-bread-around-the-table',
      title: 'Hospitality as Living Worship',
      speaker: 'Minister Hannah Morales',
      series: 'The Common Table',
      scripture: 'Acts 2:42-47',
      datePreached: '2026-11-15',
      durationSeconds: 36,
      mediaType: 'audio',
      mediaFilename: 'hospitality-living-worship-acts-2.wav',
      mimeType: 'audio/wav',
      coverUrl: '/src/assets/images/series_community_table_1796378846738.jpg',
      summary:
        'How the early church turned ordinary neighborhood meals into sacred spaces of generosity, reconciliation, and shared praise.',
      notes: [
        'Breaking bread in homes bridged social and generational divides.',
        'Glad and sincere hearts grow out of shared burdens and shared meals.',
        'Every parish neighborhood needs an open table.',
      ],
      streams: 162,
      downloads: 78,
      createdAt: '2026-11-15T16:15:00.000Z',
      chord: [261.63, 293.66, 329.63, 246.94],
    },
    {
      id: 'sermon-word-made-flesh',
      title: 'Grace Upon Grace: The Prologue of John',
      speaker: 'Pastor Nathaniel Brooks',
      series: 'Gospel of John',
      scripture: 'John 1:1-18',
      datePreached: '2026-11-08',
      durationSeconds: 40,
      mediaType: 'audio',
      mediaFilename: 'grace-upon-grace-john-1.wav',
      mimeType: 'audio/wav',
      coverUrl: '/src/assets/images/series_gospel_john_1796378846777.jpg',
      summary:
        'Exploring the opening hymn of John’s Gospel and what it means that eternal light pitched a tent right in the middle of human history.',
      notes: [
        'The Word existed before creation and speaks life into darkness.',
        'Full of grace and truth means compassion never compromises honesty.',
        'From his fullness we receive one blessing after another.',
      ],
      streams: 215,
      downloads: 118,
      createdAt: '2026-11-08T16:20:00.000Z',
      chord: [174.61, 220, 261.63, 196],
    },
  ];

  const records: SermonRecord[] = seeds.map(({chord, ...rest}) => {
    const filePath = path.resolve(SERMONS_MEDIA_DIR, rest.mediaFilename);
    const fileSizeBytes = fs.existsSync(filePath)
      ? fs.statSync(filePath).size
      : synthesizeWarmSermonWav(filePath, rest.durationSeconds, chord);
    return {
      ...rest,
      fileSizeBytes,
    };
  });

  fs.writeFileSync(SERMONS_DB_PATH, JSON.stringify(records, null, 2), 'utf8');
}

function readSermons(): SermonRecord[] {
  seedInitialSermonsIfMissing();
  try {
    const raw = fs.readFileSync(SERMONS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    return [];
  } catch {
    return [];
  }
}

function writeSermons(sermons: SermonRecord[]): void {
  fs.writeFileSync(SERMONS_DB_PATH, JSON.stringify(sermons, null, 2), 'utf8');
}

function readAdminCredential(): AdminCredentialStore | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_PATH)) {
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_PATH, 'utf8'));
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function verifyPasscode(passcode: string): boolean {
  const stored = readAdminCredential();
  if (stored) {
    const computed = hashPasscode(passcode, stored.salt);
    const a = Buffer.from(computed, 'hex');
    const b = Buffer.from(stored.hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const envPasscode = (process.env.SERMON_ADMIN_PASSCODE || '').trim();
  if (envPasscode.length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPasscode);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return false;
}

function isAdminConfigured(): boolean {
  const envPasscode = (process.env.SERMON_ADMIN_PASSCODE || '').trim();
  if (envPasscode.length > 0) {
    return true;
  }
  return readAdminCredential() !== null;
}

function createAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'media_admin',
      exp: Date.now() + 1000 * 60 * 60 * 12,
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string | undefined): boolean {
  if (!token || !token.includes('.')) {
    return false;
  }
  const [payload, sig] = token.split('.');
  if (!payload || !sig) {
    return false;
  }
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed?.role === 'media_admin' && typeof parsed?.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!verifyAdminToken(token)) {
    res.status(401).json({error: 'Media team sign-in required.'});
    return;
  }
  next();
}

function sanitizeDownloadFilename(title: string, ext: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${cleaned || 'church-sermon'}${ext}`;
}

function resolveConfinedPath(baseDir: string, rawFilename: string): string | null {
  const safeBase = path.basename(rawFilename);
  if (!safeBase || safeBase !== rawFilename) {
    return null;
  }
  const resolved = path.resolve(baseDir, safeBase);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

const ALLOWED_MEDIA_EXTS = new Set([
  '.mp3',
  '.wav',
  '.m4a',
  '.aac',
  '.ogg',
  '.flac',
  '.mp4',
  '.webm',
  '.mov',
]);

const ALLOWED_COVER_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const uploadStorage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === 'cover') {
      cb(null, COVERS_DIR);
    } else {
      cb(null, SERMONS_MEDIA_DIR);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const id = crypto.randomBytes(6).toString('hex');
    const prefix = file.fieldname === 'cover' ? 'cover' : 'sermon';
    cb(null, `${prefix}-${Date.now()}-${id}${ext}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: {
    fileSize: 250 * 1024 * 1024, // 250 MB max
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'media') {
      if (!ALLOWED_MEDIA_EXTS.has(ext)) {
        cb(new Error('Unsupported sermon media format. Use MP3, WAV, M4A, AAC, OGG, MP4, or WebM.'));
        return;
      }
      cb(null, true);
      return;
    }
    if (file.fieldname === 'cover') {
      if (!ALLOWED_COVER_EXTS.has(ext)) {
        cb(new Error('Unsupported cover image format. Use JPG, PNG, or WebP.'));
        return;
      }
      cb(null, true);
      return;
    }
    cb(new Error('Unexpected upload field.'));
  },
});

async function startServer() {
  seedInitialSermonsIfMissing();

  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json());

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  // Admin auth status
  app.get('/api/admin/status', (req, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const configured = isAdminConfigured();
    const envConfigured = Boolean((process.env.SERMON_ADMIN_PASSCODE || '').trim());
    const hasCustomPasscode = readAdminCredential() !== null;
    res.json({
      configured,
      needsClaim: !configured,
      authenticated: verifyAdminToken(token),
      envConfigured,
      hasCustomPasscode,
    });
  });

  // First-run media admin passcode setup (locks once configured or claimed)
  app.post('/api/admin/claim', (req, res) => {
    if (isAdminConfigured()) {
      res.status(409).json({error: 'Media team passcode is already configured.'});
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({error: 'Passcode must be between 4 and 64 characters.'});
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(passcode, salt);
    const payload: AdminCredentialStore = {
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    fs.writeFileSync(ADMIN_AUTH_PATH, JSON.stringify(payload, null, 2), 'utf8');
    const token = createAdminToken();
    res.status(201).json({token});
  });

  // Media admin login
  app.post('/api/admin/login', (req, res) => {
    if (!isAdminConfigured()) {
      res.status(409).json({error: 'Passcode has not been set up yet.'});
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || !verifyPasscode(passcode)) {
      res.status(401).json({error: 'Incorrect media team passcode.'});
      return;
    }
    const token = createAdminToken();
    res.json({token});
  });

  // Change media admin passcode (protected)
  app.post('/api/admin/passcode', requireAdmin, (req, res) => {
    const currentPasscode =
      typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode.trim() : '';
    const newPasscode =
      typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';

    if (!currentPasscode || !verifyPasscode(currentPasscode)) {
      res.status(401).json({error: 'Current passcode is incorrect.'});
      return;
    }
    if (newPasscode.length < 4 || newPasscode.length > 64) {
      res.status(400).json({error: 'New passcode must be between 4 and 64 characters.'});
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(newPasscode, salt);
    const payload: AdminCredentialStore = {
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };
    fs.writeFileSync(ADMIN_AUTH_PATH, JSON.stringify(payload, null, 2), 'utf8');
    res.json({updated: true, token: createAdminToken(), hasCustomPasscode: true});
  });

  // Public church service schedule for members
  app.get('/api/services', (_req, res) => {
    const config = readChurchServices();
    res.json(config);
  });

  // Update church service schedule (protected)
  app.put('/api/admin/services', requireAdmin, (req, res) => {
    const {headline, notice, services} = req.body || {};
    if (!Array.isArray(services)) {
      res.status(400).json({error: 'Services must be an array of schedule items.'});
      return;
    }

    const validatedServices: ChurchServiceScheduleItem[] = [];
    for (const item of services) {
      if (!item || typeof item !== 'object') continue;
      const id = String(
        item.id || `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      );
      const name = String(item.name || '').trim();
      const day = String(item.day || '').trim();
      const time = String(item.time || '').trim();
      const description = typeof item.description === 'string' ? item.description.trim() : '';
      const isMidweek = Boolean(item.isMidweek);

      if (!name || !day || !time) {
        res.status(400).json({error: 'Each service requires a name, day, and time.'});
        return;
      }

      validatedServices.push({
        id,
        name: name.slice(0, 100),
        day: day.slice(0, 50),
        time: time.slice(0, 80),
        description: description.slice(0, 200),
        isMidweek,
      });
    }

    if (validatedServices.length === 0) {
      res.status(400).json({error: 'Please provide at least one service in the schedule.'});
      return;
    }

    const updatedConfig: ChurchServicesConfig = {
      headline:
        typeof headline === 'string' && headline.trim()
          ? headline.trim().slice(0, 80)
          : 'Days of Service',
      notice: typeof notice === 'string' ? notice.trim().slice(0, 250) : '',
      services: validatedServices,
      updatedAt: new Date().toISOString(),
    };

    writeChurchServices(updatedConfig);
    res.json({ok: true, config: updatedConfig});
  });

  // List published sermons for church members sorted newest first
  app.get('/api/sermons', (_req, res) => {
    const sermons = readSermons()
      .filter((s) => s.published !== false)
      .sort(
        (a, b) =>
          b.datePreached.localeCompare(a.datePreached) || b.createdAt.localeCompare(a.createdAt),
      );
    res.json({sermons});
  });

  // List all sermons (including drafts) for Media Team Admin
  app.get('/api/admin/sermons', requireAdmin, (_req, res) => {
    const sermons = readSermons().sort(
      (a, b) =>
        b.datePreached.localeCompare(a.datePreached) || b.createdAt.localeCompare(a.createdAt),
    );
    res.json({sermons});
  });

  // Upload a new sermon (protected)
  app.post(
    '/api/sermons',
    requireAdmin,
    (req, res, next) => {
      upload.fields([
        {name: 'media', maxCount: 1},
        {name: 'cover', maxCount: 1},
      ])(req, res, (err) => {
        if (err) {
          res.status(400).json({error: err instanceof Error ? err.message : 'Upload failed.'});
          return;
        }
        next();
      });
    },
    (req, res) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const mediaFile = files?.media?.[0];
      const coverFile = files?.cover?.[0];

      if (!mediaFile) {
        res.status(400).json({error: 'Please attach an audio or video sermon file.'});
        return;
      }

      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const speaker = typeof req.body?.speaker === 'string' ? req.body.speaker.trim() : '';
      const series = typeof req.body?.series === 'string' ? req.body.series.trim() : '';
      const scripture = typeof req.body?.scripture === 'string' ? req.body.scripture.trim() : '';
      const datePreached =
        typeof req.body?.datePreached === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.datePreached)
          ? req.body.datePreached
          : new Date().toISOString().slice(0, 10);
      const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
      const notesRaw = typeof req.body?.notes === 'string' ? req.body.notes : '';
      const durationInput = Number(req.body?.durationSeconds);
      const presetCover = typeof req.body?.presetCover === 'string' ? req.body.presetCover.trim() : '';

      if (!title || !speaker) {
        // Clean up uploaded files on validation failure
        fs.rmSync(mediaFile.path, {force: true});
        if (coverFile) fs.rmSync(coverFile.path, {force: true});
        res.status(400).json({error: 'Sermon title and speaker name are required.'});
        return;
      }

      const ext = path.extname(mediaFile.filename).toLowerCase();
      const isVideo = ['.mp4', '.webm', '.mov'].includes(ext);
      const allowedPresets = new Set([
        '/src/assets/images/sermon_hero_sanctuary_1796378846067.jpg',
        '/src/assets/images/series_gospel_john_1796378846777.jpg',
        '/src/assets/images/series_psalms_prayer_1796378847439.jpg',
        '/src/assets/images/series_community_table_1796378846738.jpg',
      ]);

      const coverUrl = coverFile
        ? `/api/covers/${coverFile.filename}`
        : allowedPresets.has(presetCover)
          ? presetCover
          : '/src/assets/images/sermon_hero_sanctuary_1796378846067.jpg';

      const parsedNotes: string[] = String(notesRaw)
        .split('\n')
        .map((line: string) => line.trim())
        .filter((line: string) => line.length > 0)
        .slice(0, 8);

      const isPublished = req.body?.published !== 'false';
      const isFeatured = req.body?.featured === 'true';

      const newSermon: SermonRecord = {
        id: `sermon-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        title: title.slice(0, 140),
        speaker: speaker.slice(0, 100),
        series: (series || 'Sunday Worship').slice(0, 100),
        scripture: (scripture || 'Scripture Reading').slice(0, 80),
        datePreached,
        durationSeconds: Number.isFinite(durationInput) && durationInput > 0 ? Math.round(durationInput) : 0,
        mediaType: isVideo ? 'video' : 'audio',
        mediaFilename: mediaFile.filename,
        mimeType: getContentTypeForExtension(ext),
        fileSizeBytes: mediaFile.size,
        coverUrl,
        summary:
          summary.slice(0, 500) ||
          `${speaker} shares a message from ${scripture || 'Scripture'} in the ${series || 'Sunday Worship'} series.`,
        notes: parsedNotes,
        streams: 0,
        downloads: 0,
        featured: isFeatured,
        published: isPublished,
        createdAt: new Date().toISOString(),
      };

      const sermons = readSermons().map((s) => (isFeatured ? {...s, featured: false} : s));
      sermons.unshift(newSermon);
      writeSermons(sermons);
      res.status(201).json({sermon: newSermon});
    },
  );

  // Update sermon metadata, featured pin, published visibility, or cover (protected)
  app.patch(
    '/api/sermons/:id',
    requireAdmin,
    (req, res, next) => {
      if (req.is('multipart/form-data')) {
        upload.fields([{name: 'cover', maxCount: 1}])(req, res, (err) => {
          if (err) {
            res.status(400).json({error: err instanceof Error ? err.message : 'Cover upload failed.'});
            return;
          }
          next();
        });
        return;
      }
      next();
    },
    (req, res) => {
      const id = req.params.id;
      const sermons = readSermons();
      const idx = sermons.findIndex((s) => s.id === id);
      if (idx === -1) {
        res.status(404).json({error: 'Sermon not found.'});
        return;
      }

      const existing = sermons[idx];
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const coverFile = files?.cover?.[0];

      const allowedPresets = new Set([
        '/src/assets/images/sermon_hero_sanctuary_1796378846067.jpg',
        '/src/assets/images/series_gospel_john_1796378846777.jpg',
        '/src/assets/images/series_psalms_prayer_1796378847439.jpg',
        '/src/assets/images/series_community_table_1796378846738.jpg',
      ]);

      const nextTitle =
        typeof req.body?.title === 'string' && req.body.title.trim()
          ? req.body.title.trim().slice(0, 140)
          : existing.title;
      const nextSpeaker =
        typeof req.body?.speaker === 'string' && req.body.speaker.trim()
          ? req.body.speaker.trim().slice(0, 100)
          : existing.speaker;
      const nextSeries =
        typeof req.body?.series === 'string'
          ? (req.body.series.trim() || 'Sunday Worship').slice(0, 100)
          : existing.series;
      const nextScripture =
        typeof req.body?.scripture === 'string'
          ? (req.body.scripture.trim() || 'Scripture Reading').slice(0, 80)
          : existing.scripture;
      const nextDate =
        typeof req.body?.datePreached === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.datePreached)
          ? req.body.datePreached
          : existing.datePreached;
      const nextSummary =
        typeof req.body?.summary === 'string'
          ? req.body.summary.trim().slice(0, 500) || existing.summary
          : existing.summary;

      let nextCoverUrl = existing.coverUrl;
      if (coverFile) {
        if (existing.coverUrl.startsWith('/api/covers/')) {
          const oldName = existing.coverUrl.replace('/api/covers/', '');
          const oldPath = resolveConfinedPath(COVERS_DIR, oldName);
          if (oldPath && fs.existsSync(oldPath)) {
            fs.rmSync(oldPath, {force: true});
          }
        }
        nextCoverUrl = `/api/covers/${coverFile.filename}`;
      } else if (typeof req.body?.presetCover === 'string' && allowedPresets.has(req.body.presetCover.trim())) {
        nextCoverUrl = req.body.presetCover.trim();
      }

      const nextPublished =
        typeof req.body?.published === 'boolean'
          ? req.body.published
          : typeof req.body?.published === 'string'
            ? req.body.published !== 'false'
            : existing.published !== false;

      const nextFeatured =
        typeof req.body?.featured === 'boolean'
          ? req.body.featured
          : typeof req.body?.featured === 'string'
            ? req.body.featured === 'true'
            : Boolean(existing.featured);

      const updatedSermon: SermonRecord = {
        ...existing,
        title: nextTitle,
        speaker: nextSpeaker,
        series: nextSeries,
        scripture: nextScripture,
        datePreached: nextDate,
        summary: nextSummary,
        coverUrl: nextCoverUrl,
        published: nextPublished,
        featured: nextFeatured,
      };

      const nextList = sermons.map((s, i) => {
        if (i === idx) return updatedSermon;
        return nextFeatured ? {...s, featured: false} : s;
      });
      writeSermons(nextList);
      res.json({sermon: updatedSermon});
    },
  );

  // Delete a sermon (protected)
  app.delete('/api/sermons/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const sermons = readSermons();
    const target = sermons.find((s) => s.id === id);
    if (!target) {
      res.status(404).json({error: 'Sermon not found.'});
      return;
    }

    const updated = sermons.filter((s) => s.id !== id);
    writeSermons(updated);

    const mediaPath = resolveConfinedPath(SERMONS_MEDIA_DIR, target.mediaFilename);
    if (mediaPath && fs.existsSync(mediaPath)) {
      fs.rmSync(mediaPath, {force: true});
    }
    if (target.coverUrl.startsWith('/api/covers/')) {
      const coverName = target.coverUrl.replace('/api/covers/', '');
      const coverPath = resolveConfinedPath(COVERS_DIR, coverName);
      if (coverPath && fs.existsSync(coverPath)) {
        fs.rmSync(coverPath, {force: true});
      }
    }

    res.json({deleted: true, id});
  });

  // Record real stream or mobile download count
  app.post('/api/sermons/:id/metrics', (req, res) => {
    const id = req.params.id;
    const type = req.body?.type;
    if (type !== 'stream' && type !== 'download') {
      res.status(400).json({error: 'Invalid metric type.'});
      return;
    }
    const sermons = readSermons();
    const idx = sermons.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({error: 'Sermon not found.'});
      return;
    }
    if (type === 'stream') {
      sermons[idx].streams += 1;
    } else {
      sermons[idx].downloads += 1;
    }
    writeSermons(sermons);
    res.json({sermon: sermons[idx]});
  });

  // Stream sermon media with HTTP Range requests OR download as attachment to mobile device
  app.get('/api/media/:filename', (req, res) => {
    const filename = req.params.filename;
    const filePath = resolveConfinedPath(SERMONS_MEDIA_DIR, filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({error: 'Sermon audio/video file not found.'});
      return;
    }

    const stat = fs.statSync(filePath);
    const totalSize = stat.size;
    const ext = path.extname(filename);
    const contentType = getContentTypeForExtension(ext);
    const isDownload = req.query.download === '1' || req.query.download === 'true';

    if (isDownload) {
      const requestedTitle = typeof req.query.title === 'string' ? req.query.title : 'church-sermon';
      const downloadName = sanitizeDownloadFilename(requestedTitle, ext);
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(totalSize));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;

      if (start >= totalSize || end >= totalSize || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkSize));
      res.setHeader('Content-Type', contentType);
      fs.createReadStream(filePath, {start, end}).pipe(res);
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(totalSize));
    res.setHeader('Content-Type', contentType);
    fs.createReadStream(filePath).pipe(res);
  });

  // Serve uploaded cover artwork safely
  app.get('/api/covers/:filename', (req, res) => {
    const filename = req.params.filename;
    const filePath = resolveConfinedPath(COVERS_DIR, filename);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({error: 'Cover image not found.'});
      return;
    }
    const ext = path.extname(filename);
    res.setHeader('Content-Type', getContentTypeForExtension(ext));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(filePath).pipe(res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: hmrDisabled ? false : {server: httpServer},
        hmr: hmrDisabled ? false : {server: httpServer},
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SGPC Media (Saving Grace Pentecostal Church) streaming server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
