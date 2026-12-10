import fs from 'node:fs';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(mtime: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, mtime.getFullYear());
  const month = mtime.getMonth() + 1;
  const day = mtime.getDate();
  const hours = mtime.getHours();
  const minutes = mtime.getMinutes();
  const seconds = Math.floor(mtime.getSeconds() / 2);
  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

export interface ZipEntryInput {
  archivePath: string;
  data: Buffer;
  mtime?: Date;
}

export function buildZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanPath = entry.archivePath.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBuf = Buffer.from(cleanPath, 'utf8');
    const rawData = entry.data;
    const compressed = deflateRawSync(rawData, { level: 6 });
    const useDeflate = compressed.length < rawData.length;
    const payload = useDeflate ? compressed : rawData;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(rawData);
    const { dosTime, dosDate } = toDosTimeDate(entry.mtime ?? new Date());

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, payload);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

const ALLOWED_ROOT_FILES = [
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'index.html',
  'metadata.json',
  'server.ts',
  '.env.example',
];

const ALLOWED_DIRS = ['src', 'server', 'public', 'android-app'];

function shouldSkipPath(relPosixPath: string): boolean {
  const parts = relPosixPath.split('/');
  if (
    parts.some(
      (p) =>
        p === 'node_modules' ||
        p === 'dist' ||
        p === 'build' ||
        p === '.gradle' ||
        p === '.git' ||
        p === '.data' ||
        p === '.playwright-cli' ||
        p === '.env' ||
        p.endsWith('.log')
    )
  ) {
    return true;
  }
  if (relPosixPath.startsWith('public/assets/aistudio')) {
    return true;
  }
  return false;
}

interface CollectedZipFileMeta {
  archivePath: string;
  absPath: string;
  mtime: Date;
}

function collectProjectFiles(projectRoot: string): {
  files: CollectedZipFileMeta[];
  androidFileCount: number;
  distBundled: boolean;
} {
  const resolvedRoot = path.resolve(projectRoot);
  const files: CollectedZipFileMeta[] = [];
  let androidFileCount = 0;

  for (const file of ALLOWED_ROOT_FILES) {
    const abs = path.join(resolvedRoot, file);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      const stat = fs.statSync(abs);
      files.push({
        archivePath: `hokm-project/${file}`,
        absPath: abs,
        mtime: stat.mtime,
      });
    }
  }

  const walkDir = (dirAbs: string) => {
    const items = fs.readdirSync(dirAbs, { withFileTypes: true });
    for (const item of items) {
      const childAbs = path.join(dirAbs, item.name);
      const relPosix = path.relative(resolvedRoot, childAbs).split(path.sep).join('/');
      if (shouldSkipPath(relPosix)) continue;
      if (item.isDirectory()) {
        walkDir(childAbs);
      } else if (item.isFile()) {
        const stat = fs.statSync(childAbs);
        const archivePath = `hokm-project/${relPosix}`;
        if (relPosix.startsWith('android-app/')) {
          androidFileCount += 1;
        }
        files.push({
          archivePath,
          absPath: childAbs,
          mtime: stat.mtime,
        });
      }
    }
  };

  for (const dir of ALLOWED_DIRS) {
    const abs = path.join(resolvedRoot, dir);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      walkDir(abs);
    }
  }

  // Also bundle built dist/ web assets directly into android-app/app/src/main/assets/www/
  let distBundled = false;
  const distDir = path.join(resolvedRoot, 'dist');
  if (fs.existsSync(distDir) && fs.statSync(distDir).isDirectory()) {
    const walkDist = (dirAbs: string) => {
      const items = fs.readdirSync(dirAbs, { withFileTypes: true });
      for (const item of items) {
        const childAbs = path.join(dirAbs, item.name);
        const relFromDist = path.relative(distDir, childAbs).split(path.sep).join('/');
        if (
          relFromDist === 'assets/aistudio' ||
          relFromDist.startsWith('assets/aistudio/') ||
          relFromDist === 'src/assets' ||
          relFromDist.startsWith('src/assets/') ||
          shouldSkipPath(relFromDist)
        ) {
          continue;
        }
        if (item.isDirectory()) {
          walkDist(childAbs);
        } else if (item.isFile()) {
          distBundled = true;
          const stat = fs.statSync(childAbs);
          androidFileCount += 1;
          files.push({
            archivePath: `hokm-project/android-app/app/src/main/assets/www/${relFromDist}`,
            absPath: childAbs,
            mtime: stat.mtime,
          });
        }
      }
    };
    walkDist(distDir);
  }

  files.sort((a, b) => a.archivePath.localeCompare(b.archivePath));
  return { files, androidFileCount, distBundled };
}

export function getProjectPackageStats(projectRoot: string): {
  zipFileCount: number;
  androidFileCount: number;
  distBundled: boolean;
  apkReady: boolean;
} {
  const { files, androidFileCount, distBundled } = collectProjectFiles(projectRoot);
  return {
    zipFileCount: files.length,
    androidFileCount,
    distBundled,
    apkReady: androidFileCount >= 10,
  };
}

export interface BuiltProjectZip {
  buffer: Buffer;
  fileCount: number;
  androidFileCount: number;
  distBundled: boolean;
}

export function buildProjectZip(projectRoot: string): BuiltProjectZip {
  const { files, androidFileCount, distBundled } = collectProjectFiles(projectRoot);
  const entries: ZipEntryInput[] = files.map((f) => ({
    archivePath: f.archivePath,
    data: fs.readFileSync(f.absPath),
    mtime: f.mtime,
  }));

  return {
    buffer: buildZipBuffer(entries),
    fileCount: entries.length,
    androidFileCount,
    distBundled,
  };
}

let cachedZipState: {
  root: string;
  builtAt: number;
  stamp: string;
  result: BuiltProjectZip;
} | null = null;

function computeBuildStamp(projectRoot: string): string {
  const probes = ['package.json', 'src/game/version.ts', 'dist/index.html'];
  return probes
    .map((rel) => {
      try {
        const st = fs.statSync(path.join(projectRoot, rel));
        return `${rel}:${st.mtimeMs}:${st.size}`;
      } catch {
        return `${rel}:missing`;
      }
    })
    .join('|');
}

export function getCachedProjectZip(projectRoot: string): BuiltProjectZip {
  const resolvedRoot = path.resolve(projectRoot);
  const stamp = computeBuildStamp(resolvedRoot);
  const now = Date.now();
  if (
    cachedZipState &&
    cachedZipState.root === resolvedRoot &&
    cachedZipState.stamp === stamp &&
    now - cachedZipState.builtAt < 90_000
  ) {
    return cachedZipState.result;
  }
  const result = buildProjectZip(resolvedRoot);
  cachedZipState = { root: resolvedRoot, builtAt: now, stamp, result };
  return result;
}

