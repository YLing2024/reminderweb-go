/**
 * 通用安卓备份互通回归（不绑定任何特定备份文件）。
 *
 * 与 `android-backup.e2e.test.ts` 的区别：那个文件断言的是某一份负责人真机备份的
 * 具体内容（主题 PURPLE、种子、标题文案），换一份备份就会失败；本文件只验证**互通性质**：
 * 任意一份安卓备份解开后，经本端归一化，字段名与值必须无损。
 *
 * 这正是不被某份 fixture 绑住的强断言：15 份真机备份（每份 90 条提醒 × 30 字段）
 * 实测差异为 0（仅 JSON 键顺序不同，语义一致）。
 *
 * 用法（不入库，运行前指向真机包）：
 *   REMINDER_ANDROID_BACKUP_ZIP=/path/to/reminder-backup.zip \
 *     npx vitest run src/lib/android-backup.interop.test.ts
 *
 * 未设置环境变量时整组跳过，CI 不依赖外部文件。
 */
import { describe, expect, it } from 'vitest';
import { decodeArchive, encodeArchive, parseBackupData } from './backup';

const BACKUP_PATH = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  ?.env?.REMINDER_ANDROID_BACKUP_ZIP;

type Obj = Record<string, unknown>;

/** 递归按键名排序，抵消 JSON 键序差异后再比较。 */
function canon(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canon);
  if (value && typeof value === 'object') {
    const obj = value as Obj;
    return Object.fromEntries(Object.keys(obj).sort().map((k) => [k, canon(obj[k])]));
  }
  return value;
}

/**
 * 差异分三类：
 *   A 仅键序不同 —— 语义相同
 *   B 原始缺键、归一化补上上游声明里的默认值 —— 语义相同（安卓端 kotlinx.serialization
 *     读取时本就会应用同一份默认值），因此允许
 *   C 共享键的值被改写 —— **有害，必须为零**
 */
function diffClass(raw: unknown, norm: unknown): 'A' | 'B' | 'C' {
  if (JSON.stringify(canon(raw)) === JSON.stringify(canon(norm))) return 'A';
  if (raw && norm && typeof raw === 'object' && typeof norm === 'object' && !Array.isArray(raw)) {
    const r = raw as Obj;
    const n = norm as Obj;
    // 原始键必须都还在，且值不变；只允许多出新的默认键
    const removedNone = Object.keys(r).every((k) => k in n);
    const sharedUnchanged = Object.keys(r).every(
      (k) => JSON.stringify(canon(r[k])) === JSON.stringify(canon(n[k])),
    );
    if (removedNone && sharedUnchanged) return 'B';
  }
  return 'C';
}

async function readBackup(path: string): Promise<Uint8Array> {
  const moduleName = 'node:fs';
  const fs = (await import(/* @vite-ignore */ moduleName)) as {
    readFileSync: (file: string) => Uint8Array;
  };
  return new Uint8Array(fs.readFileSync(path));
}

describe.skipIf(BACKUP_PATH === undefined)('安卓备份互通（任意备份）', () => {
  it('归一化后每一条提醒的每个字段都与原始 metadata 语义相同', async () => {
    const bytes = await readBackup(BACKUP_PATH!);
    const content = await decodeArchive(bytes);
    const raw = JSON.parse(content.metadataJson) as { reminders: Obj[]; tags?: Obj[] };
    const parsed = parseBackupData(content.metadataJson);

    expect(raw.reminders.length).toBeGreaterThan(0);
    expect(parsed.reminders.length).toBe(raw.reminders.length);

    const diffs: string[] = [];
    const stat = { A: 0, B: 0, C: 0 };
    let checked = 0;

    for (let i = 0; i < raw.reminders.length; i++) {
      const before = raw.reminders[i]!;
      const after = parsed.reminders[i]! as Obj;
      for (const key of Object.keys(before)) {
        checked++;
        const cls = diffClass(before[key], after[key]);
        stat[cls]++;
        if (cls === 'C') {
          diffs.push(
            `[${i}] id=${String(before.id)} ${key}: ${JSON.stringify(before[key])} → ${JSON.stringify(after[key])}`,
          );
        }
      }
    }

    // 只有「值被改写」才算互通破损；键序与补默认值都允许
    expect(diffs.slice(0, 10)).toEqual([]);
    expect(stat.C).toBe(0);
    expect(checked).toBeGreaterThan(0);
  });

  it('明文导出再导入往返，提醒与标签完全一致', async () => {
    const bytes = await readBackup(BACKUP_PATH!);
    const content = await decodeArchive(bytes);
    const first = parseBackupData(content.metadataJson);

    const plain = await encodeArchive(
      { metadataJson: content.metadataJson, images: content.images, fonts: content.fonts },
      false,
    );
    const second = parseBackupData((await decodeArchive(plain)).metadataJson);

    expect(second.reminders).toEqual(first.reminders);
    expect(second.tags).toEqual(first.tags);
  });
});
