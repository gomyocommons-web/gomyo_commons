// Google Drive REST v3 ラッパ（バックエンドサーバなし・ブラウザから直接呼ぶ）
// ----------------------------------------------------------------------------
import { DRIVE_ROOT_NAME, DRIVE_ROOT_ID } from "../config";

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
export const FOLDER_MIME = "application/vnd.google-apps.folder";

const FILE_FIELDS =
  "id,name,mimeType,size,modifiedTime,thumbnailLink,iconLink,webViewLink," +
  "videoMediaMetadata(durationMillis,width,height),imageMediaMetadata(width,height)";

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  thumbnailLink?: string;
  iconLink?: string;
  webViewLink?: string;
  videoMediaMetadata?: { durationMillis?: string; width?: number; height?: number };
  imageMediaMetadata?: { width?: number; height?: number };
}

export function isFolder(item: DriveItem): boolean {
  return item.mimeType === FOLDER_MIME;
}
export function isVideo(item: DriveItem): boolean {
  return item.mimeType.startsWith("video/");
}
export function isImage(item: DriveItem): boolean {
  return item.mimeType.startsWith("image/");
}

/** 認証付き fetch。401 は分かりやすいエラーに変換（トークン期限切れ→再ログイン誘導） */
async function driveFetch(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
  });
  if (res.status === 401) {
    const e = new Error("ログインの有効期限が切れました。もう一度ログインしてください。");
    (e as any).code = 401;
    throw e;
  }
  if (!res.ok) {
    let msg = `Drive API エラー (${res.status})`;
    try {
      const j = await res.json();
      if (j?.error?.message) msg += `: ${j.error.message}`;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return res;
}

const common = "supportsAllDrives=true&includeItemsFromAllDrives=true";

/** フォルダ直下の子（フォルダ→ファイルの順、名前昇順）をすべて取得 */
export async function listChildren(token: string, folderId: string): Promise<DriveItem[]> {
  const items: DriveItem[] = [];
  let pageToken: string | undefined;
  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const fields = encodeURIComponent(`nextPageToken,files(${FILE_FIELDS})`);
    let url =
      `${API}/files?q=${q}&fields=${fields}&pageSize=1000` +
      `&orderBy=${encodeURIComponent("folder,name_natural")}&${common}`;
    if (pageToken) url += `&pageToken=${pageToken}`;
    const res = await driveFetch(token, url);
    const j = await res.json();
    items.push(...(j.files || []));
    pageToken = j.nextPageToken;
  } while (pageToken);
  return items;
}

/**
 * ルートフォルダ（例: 五名コモンズ）を取得。
 * config に DRIVE_ROOT_ID があれば ID で確定取得（同名フォルダの取り違えを防止）、
 * 無ければ名前で検索（共有された sharedWithMe も対象）。
 */
export async function findRootFolder(token: string): Promise<DriveItem | null> {
  if (DRIVE_ROOT_ID) {
    const fields = encodeURIComponent(`id,name,mimeType`);
    const res = await driveFetch(token, `${API}/files/${DRIVE_ROOT_ID}?fields=${fields}&${common}`);
    return res.json();
  }
  const q = encodeURIComponent(
    `name = '${DRIVE_ROOT_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false`
  );
  const fields = encodeURIComponent(`files(id,name,mimeType)`);
  const url = `${API}/files?q=${q}&fields=${fields}&${common}`;
  const res = await driveFetch(token, url);
  const j = await res.json();
  return (j.files && j.files[0]) || null;
}

/** 親フォルダ内で名前一致の子フォルダを探す（無ければ null） */
async function findChildFolder(
  token: string,
  parentId: string,
  name: string
): Promise<DriveItem | null> {
  const q = encodeURIComponent(
    `'${parentId}' in parents and name = '${name.replace(/'/g, "\\'")}' ` +
      `and mimeType = '${FOLDER_MIME}' and trashed = false`
  );
  const fields = encodeURIComponent(`files(id,name,mimeType)`);
  const res = await driveFetch(token, `${API}/files?q=${q}&fields=${fields}&${common}`);
  const j = await res.json();
  return (j.files && j.files[0]) || null;
}

async function createFolder(token: string, parentId: string, name: string): Promise<DriveItem> {
  const res = await driveFetch(token, `${API}/files?${common}&fields=id,name,mimeType`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
  });
  return res.json();
}

/** parentId 以下に path（フォルダ名の配列）を辿って作成し、末端フォルダIDを返す */
export async function ensureFolderPath(
  token: string,
  parentId: string,
  path: string[]
): Promise<string> {
  let cur = parentId;
  for (const name of path) {
    const found = await findChildFolder(token, cur, name);
    cur = found ? found.id : (await createFolder(token, cur, name)).id;
  }
  return cur;
}

/** 1ファイルの中身を Blob で取得（ダウンロード・プレビュー用） */
export async function downloadBlob(token: string, fileId: string): Promise<Blob> {
  // acknowledgeAbuse=true: 大容量・共有ファイルで出る警告(403)を回避（内部メンバー用ツールのため）
  const res = await driveFetch(
    token,
    `${API}/files/${fileId}?alt=media&acknowledgeAbuse=true&${common}`
  );
  return res.blob();
}

/** ゴミ箱へ（完全削除ではなくゴミ箱移動＝誤操作からの復元が可能） */
export async function trashFile(token: string, fileId: string): Promise<void> {
  await driveFetch(token, `${API}/files/${fileId}?${common}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
}

export interface UploadProgress {
  (loaded: number, total: number): void;
}

/** multipart アップロード（メタデータ＋中身を1リクエストで送る） */
export async function uploadFile(
  token: string,
  parentId: string,
  file: File,
  onProgress?: UploadProgress
): Promise<DriveItem> {
  const metadata = { name: file.name, parents: [parentId] };
  const boundary = "-------gomyo" + Math.random().toString(36).slice(2);
  const head =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify(metadata) +
    `\r\n--${boundary}\r\nContent-Type: ${file.type || "application/octet-stream"}\r\n\r\n`;
  const tail = `\r\n--${boundary}--`;
  const body = new Blob([head, file, tail], { type: `multipart/related; boundary=${boundary}` });

  // 進捗を出すため XHR を使用
  return new Promise<DriveItem>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `${UPLOAD}/files?uploadType=multipart&${common}&fields=${encodeURIComponent(FILE_FIELDS)}`
    );
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Content-Type", `multipart/related; boundary=${boundary}`);
    if (onProgress) xhr.upload.onprogress = (e) => onProgress(e.loaded, e.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText));
      else reject(new Error(`アップロード失敗 (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("アップロード中に通信エラーが発生しました。"));
    xhr.send(body);
  });
}

/** 共有リンクを発行（リンクを知っている全員が閲覧可）し、閲覧URLを返す */
export async function createShareLink(token: string, fileId: string): Promise<string> {
  await driveFetch(token, `${API}/files/${fileId}/permissions?${common}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "reader", type: "anyone" }),
  });
  const res = await driveFetch(token, `${API}/files/${fileId}?fields=webViewLink&${common}`);
  const j = await res.json();
  return j.webViewLink as string;
}

/** サムネイル URL を指定サイズに調整（=sNNN を差し替え） */
export function sizedThumb(link: string | undefined, size = 320): string | undefined {
  if (!link) return undefined;
  return link.replace(/=s\d+$/, `=s${size}`);
}
