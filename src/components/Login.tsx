import { useState } from "react";
import { signIn, type Session } from "../auth/google";

export function Login({ onSignedIn }: { onSignedIn: (s: Session) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handle() {
    setBusy(true);
    setError(null);
    try {
      const s = await signIn();
      onSignedIn(s);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "ログインに失敗しました。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div className="panel">
        <div className="mark">🌿📷</div>
        <h1>五名コモンズ_photocloud</h1>
        <div className="tag">五名コモンズ メンバー専用 写真・動画クラウド</div>
        <button className="gbtn" onClick={handle} disabled={busy}>
          {busy ? "ログイン中…" : "Google でログイン"}
        </button>
        {error && <div className="error">{error}</div>}
        <div className="note">
          登録メンバーの Google アカウントでログインしてください。
          <br />
          写真・動画は五名コモンズの共有ドライブに保存され、どの端末からでも同じ内容を見られます。
        </div>
      </div>
    </div>
  );
}
