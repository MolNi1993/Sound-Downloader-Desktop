import fs from 'node:fs';
import { promisify } from 'node:util';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import yauzl from 'yauzl';
import yazl from 'yazl';

/** Names in ZIP files are UTF-8, or an old single-byte code page. */
function decodeName(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return bytes.toString('latin1');
  }
}

export async function isZip(path) {
  const file = await fs.promises.open(path);
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(2), 0, 2, 0);
    return bytesRead === 2 && buffer.toString('latin1') === 'PK';
  } finally {
    await file.close();
  }
}

/** Opens a ZIP file and gives its files to [work]: a list of names and a way to read one of them. */
export async function readZip(path, work) {
  const zip = await promisify(yauzl.open)(path, { lazyEntries: true, autoClose: false, decodeStrings: false });
  try {
    const entries = new Map();
    await new Promise((resolve, reject) => {
      zip.on('error', reject);
      zip.on('end', resolve);
      zip.on('entry', (entry) => {
        const name = decodeName(entry.fileName).replaceAll('\\', '/');
        if (!name.endsWith('/')) entries.set(name, entry);
        zip.readEntry();
      });
      zip.readEntry();
    });
    const open = promisify(zip.openReadStream.bind(zip));
    return await work([...entries.keys()], (name) => open(entries.get(name)));
  } finally {
    zip.close();
  }
}

/**
 * Writes a ZIP file to [output]. Entries have a name and either "path" (a file) or "text".
 * [onData] hears about every piece that has been read from a file.
 */
export async function writeZip(output, entries, { signal, onStart, onData, onFile }) {
  const zip = new yazl.ZipFile();
  const failed = new Promise((_, reject) => zip.on('error', reject));
  failed.catch(() => {});
  for (const entry of entries) {
    if (entry.text !== undefined) {
      zip.addBuffer(Buffer.from(entry.text), entry.name);
      continue;
    }
    // Opened only when it is this file's turn, so that hundreds of sounds do not mean hundreds of open files.
    zip.addReadStreamLazy(entry.name, { compressionLevel: 1, size: entry.size, mtime: entry.mtime }, (ready) => {
      onStart(entry);
      let done = 0;
      const counter = new Transform({
        transform(chunk, _, next) {
          done += chunk.length;
          onData(entry, done);
          next(null, chunk);
        },
        flush(next) {
          onFile(entry);
          next();
        },
      });
      const source = fs.createReadStream(entry.path, { highWaterMark: 256 * 1024 });
      source.on('error', (e) => zip.emit('error', e));
      // After a stop nobody reads on, and an open file could not be moved or deleted on Windows.
      signal?.addEventListener('abort', () => source.destroy());
      ready(null, source.pipe(counter));
    });
  }
  zip.end();
  await Promise.race([pipeline(zip.outputStream, output, { signal }), failed]);
}
