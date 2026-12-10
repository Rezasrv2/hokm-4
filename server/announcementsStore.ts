import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface OwnerAnnouncement {
  id: string;
  title: string;
  body: string;
  author: string;
  createdAt: number;
}

const DEFAULT_STORE_PATH = path.resolve(
  process.cwd(),
  '.data',
  'announcements.json'
);
const MAX_ANNOUNCEMENTS = 40;

export class AnnouncementsStore {
  private readonly storePath: string | null;
  private items: OwnerAnnouncement[] = [];

  constructor(storePath: string | null = DEFAULT_STORE_PATH) {
    this.storePath = storePath;
    this.loadFromDisk();
  }

  private loadFromDisk() {
    if (!this.storePath) return;
    try {
      if (!fs.existsSync(this.storePath)) return;
      const raw = fs.readFileSync(this.storePath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return;
      this.items = parsed
        .filter((entry): entry is OwnerAnnouncement => {
          if (!entry || typeof entry !== 'object') return false;
          const obj = entry as Partial<OwnerAnnouncement>;
          return (
            typeof obj.id === 'string' &&
            typeof obj.title === 'string' &&
            typeof obj.body === 'string' &&
            typeof obj.createdAt === 'number'
          );
        })
        .slice(0, MAX_ANNOUNCEMENTS);
    } catch {
      this.items = [];
    }
  }

  private persistToDisk() {
    if (!this.storePath) return;
    try {
      const dir = path.dirname(this.storePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.storePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.items, null, 2), 'utf8');
      fs.renameSync(tmp, this.storePath);
    } catch {
      // Ignore disk write failure
    }
  }

  public list(): OwnerAnnouncement[] {
    return [...this.items];
  }

  public publish(
    titleInput: string,
    bodyInput: string,
    authorInput = 'مالک بازی'
  ):
    | { ok: true; announcement: OwnerAnnouncement }
    | { ok: false; error: string } {
    const title = titleInput.trim().replace(/\s+/g, ' ');
    const body = bodyInput.trim();
    const author = authorInput.trim() || 'مالک بازی';

    if (title.length < 2 || title.length > 80) {
      return { ok: false, error: 'عنوان اعلان باید بین ۲ تا ۸۰ کاراکتر باشد' };
    }
    if (body.length < 2 || body.length > 600) {
      return { ok: false, error: 'متن اعلان باید بین ۲ تا ۶۰۰ کاراکتر باشد' };
    }

    const announcement: OwnerAnnouncement = {
      id: randomUUID(),
      title,
      body,
      author,
      createdAt: Date.now(),
    };
    this.items = [announcement, ...this.items].slice(0, MAX_ANNOUNCEMENTS);
    this.persistToDisk();
    return { ok: true, announcement };
  }

  public remove(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length === before) return false;
    this.persistToDisk();
    return true;
  }
}
