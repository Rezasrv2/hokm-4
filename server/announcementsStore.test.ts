import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AnnouncementsStore } from './announcementsStore.ts';

test('AnnouncementsStore: publish, validate, persist to disk, and delete', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hokm-ann-test-'));
  const filePath = path.join(dir, 'announcements.json');

  try {
    const store = new AnnouncementsStore(filePath);
    assert.deepEqual(store.list(), []);

    const invalidTitle = store.publish('a', 'متن معتبر برای اعلان');
    assert.equal(invalidTitle.ok, false);

    const invalidBody = store.publish('عنوان معتبر', 'x');
    assert.equal(invalidBody.ok, false);

    const p1 = store.publish('به‌روزرسانی جدید', 'نسخه جدید با قالب فیروزه‌ای آماده شد', 'مالک');
    assert.equal(p1.ok, true);

    const p2 = store.publish('پیام مهم', 'مسابقه دوستانه امشب ساعت ۱۰ شروع می‌شود', 'مالک');
    assert.equal(p2.ok, true);

    const list = store.list();
    assert.equal(list.length, 2);
    assert.equal(list[0].title, 'پیام مهم');
    assert.equal(list[1].title, 'به‌روزرسانی جدید');

    // Reload from disk in a fresh store instance
    const reloaded = new AnnouncementsStore(filePath);
    assert.equal(reloaded.list().length, 2);
    assert.equal(reloaded.list()[0].body, 'مسابقه دوستانه امشب ساعت ۱۰ شروع می‌شود');

    if (p1.ok) {
      assert.equal(reloaded.remove(p1.announcement.id), true);
      assert.equal(reloaded.remove('non-existent-id'), false);
      assert.equal(reloaded.list().length, 1);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
