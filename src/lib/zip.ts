// 複数ファイルを zip 化して保存（fflate を使用）
// ----------------------------------------------------------------------------
import { zip } from "fflate";
import { downloadBlob, type DriveItem } from "../drive/api";

/** ブラウザで Blob を保存（ダウンロード）させる */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** 同名ファイルに連番を付けて衝突回避 */
function uniqueName(used: Set<string>, name: string): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let i = 2;
  let candidate = `${base}_${i}${ext}`;
  while (used.has(candidate)) {
    i += 1;
    candidate = `${base}_${i}${ext}`;
  }
  used.add(candidate);
  return candidate;
}

export interface ZipProgress {
  (done: number, total: number, currentName: string): void;
}

/**
 * 選択ファイル群を Drive から取得し、1つの zip にまとめて保存する。
 * folderPrefix を渡すと zip 内でそのフォルダ配下に格納（シーン別の構造を保つ）。
 */
export async function downloadItemsAsZip(
  token: string,
  items: DriveItem[],
  zipName: string,
  folderPrefix = "",
  onProgress?: ZipProgress
): Promise<void> {
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  let done = 0;
  for (const it of items) {
    onProgress?.(done, items.length, it.name);
    const blob = await downloadBlob(token, it.id);
    const buf = new Uint8Array(await blob.arrayBuffer());
    const name = uniqueName(used, it.name);
    files[folderPrefix ? `${folderPrefix}/${name}` : name] = buf;
    done += 1;
    onProgress?.(done, items.length, it.name);
  }

  const zipped: Uint8Array = await new Promise((resolve, reject) => {
    zip(files, { level: 0 }, (err, data) => (err ? reject(err) : resolve(data)));
  });
  // fflate の Uint8Array を BlobPart として渡す（TS の厳格な型を回避）
  saveBlob(new Blob([zipped as unknown as BlobPart], { type: "application/zip" }), zipName);
}
