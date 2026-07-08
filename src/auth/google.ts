// Google ログイン（GIS トークンクライアント）と許可メールチェック
// ----------------------------------------------------------------------------
import { GOOGLE_CLIENT_ID, DRIVE_SCOPE, ALLOWED_EMAILS } from "../config";

export interface Session {
  accessToken: string;
  email: string;
  name: string;
  picture?: string;
  expiresAt: number; // epoch ms
}

let tokenClient: TokenClient | null = null;

/** GIS スクリプトの読み込みを待つ */
function waitForGis(timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (window.google?.accounts?.oauth2) return resolve();
      if (Date.now() - start > timeoutMs)
        return reject(new Error("Google ログインの読み込みに失敗しました。通信環境をご確認ください。"));
      setTimeout(tick, 100);
    };
    tick();
  });
}

/** アクセストークンから本人情報（メール等）を取得 */
async function fetchUserInfo(accessToken: string): Promise<{
  email: string;
  name: string;
  picture?: string;
}> {
  const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error("ユーザー情報の取得に失敗しました。");
  const j = await res.json();
  return { email: (j.email || "").toLowerCase(), name: j.name || j.email, picture: j.picture };
}

export function isAllowed(email: string): boolean {
  return ALLOWED_EMAILS.map((e) => e.toLowerCase()).includes(email.toLowerCase());
}

export class NotAllowedError extends Error {
  constructor(public email: string) {
    super(`このアカウント（${email}）はログインを許可されていません。管理者にお問い合わせください。`);
    this.name = "NotAllowedError";
  }
}

/** ログイン実行。トークン取得 → 本人確認 → 許可メールチェック */
export async function signIn(): Promise<Session> {
  await waitForGis();
  if (GOOGLE_CLIENT_ID.startsWith("ここに")) {
    throw new Error("セットアップ未完了: src/config.ts に Google クライアントID を設定してください。");
  }

  const resp = await new Promise<TokenResponse>((resolve, reject) => {
    tokenClient = window.google!.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      prompt: "",
      callback: (r) => {
        if (r.error) reject(new Error(r.error_description || r.error));
        else resolve(r);
      },
      error_callback: (e) => reject(new Error(e.message || e.type)),
    });
    // prompt を空にすると、初回のみ同意画面・2回目以降は素早く再取得（UX向上）
    tokenClient.requestAccessToken({ prompt: "" });
  });

  const info = await fetchUserInfo(resp.access_token);
  if (!isAllowed(info.email)) {
    // 許可外はトークンを破棄
    window.google?.accounts.oauth2.revoke(resp.access_token);
    throw new NotAllowedError(info.email);
  }

  return {
    accessToken: resp.access_token,
    email: info.email,
    name: info.name,
    picture: info.picture,
    expiresAt: Date.now() + (resp.expires_in - 60) * 1000,
  };
}

export function signOut(session: Session | null) {
  if (session?.accessToken) window.google?.accounts.oauth2.revoke(session.accessToken);
}
