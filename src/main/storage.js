import fs from 'node:fs';
import path from 'node:path';
import { Problem, SiteError, Stopped } from './models.js';
import { cleanFolder, cleanName } from './names.js';

const ROOT = 'Sound Downloader';

/** Saves to "Downloads/Sound Downloader" or to the folder the user picked. */
export class Storage {
  /** @param {string} downloads the Downloads folder of the user */
  constructor(downloads, settings) {
    this.downloads = downloads;
    this.settings = settings;
  }

  get root() {
    return this.settings.value.folder ?? path.join(this.downloads, ROOT);
  }

  pathOf(folders, name) {
    return path.join(this.root, ...folders.filter((f) => f.trim()).map(cleanFolder), cleanName(name));
  }

  /** Writes a file by way of [fill], which gets a path to write to. Replaces an older file of the same name. */
  async write(folders, name, fill) {
    const target = this.pathOf(folders, name);
    const part = `${target}.part`;
    try {
      await fs.promises.mkdir(path.dirname(target), { recursive: true });
      await fill(part);
      await fs.promises.rename(part, target);
      const { size } = await fs.promises.stat(target);
      return { path: target, name: path.basename(target), bytes: size };
    } catch (e) {
      await fs.promises.rm(part, { force: true }).catch(() => {});
      if (e instanceof SiteError || e instanceof Stopped || e.name === 'AbortError') throw e;
      throw new SiteError(Problem.STORAGE, String(e));
    }
  }

  /** Moves a finished file into its folder. */
  save(folders, name, file) {
    return this.write(folders, name, async (part) => {
      try {
        await fs.promises.rename(file, part);
      } catch (e) {
        if (e.code !== 'EXDEV') throw e;
        await fs.promises.copyFile(file, part);
        await fs.promises.rm(file, { force: true });
      }
    });
  }

  /** Free bytes on the drive of the target folder, or null if the system does not tell. */
  free() {
    return freeSpace(this.root);
  }
}

export async function freeSpace(folder) {
  for (let at = folder; ; at = path.dirname(at)) {
    try {
      const { bavail, bsize } = await fs.promises.statfs(at);
      return bavail * bsize;
    } catch {
      if (path.dirname(at) === at) return null;
    }
  }
}
