import { useRef, useState } from "react";
import { uploadFile } from "../drive/api";

interface Props {
  token: string;
  parentId: string;
  parentName: string;
  onClose: () => void;
  onDone: (count: number) => void;
}

/** 現在開いているフォルダへ写真・動画をアップロード（編集後ツリー等に入って使う想定） */
export function Uploader({ token, parentId, parentName, onClose, onDone }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [pct, setPct] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!files.length) return;
    setBusy(true);
    setError(null);
    try {
      for (let i = 0; i < files.length; i++) {
        setDone(i);
        await uploadFile(token, parentId, files[i], (loaded, total) =>
          setPct(total ? Math.round((loaded / total) * 100) : 0)
        );
      }
      setDone(files.length);
      onDone(files.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : "アップロードに失敗しました。");
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>アップロード</h3>
        <p>
          保存先フォルダ: <b>{parentName}</b>
          <br />
          写真・動画を選んでください。（編集後の成果物はこのフォルダに入ります）
        </p>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          style={{ display: "none" }}
          onChange={(e) => setFiles(Array.from(e.target.files || []))}
        />
        {!busy && (
          <button
            className="btn"
            style={{ marginTop: 14, width: "100%" }}
            onClick={() => inputRef.current?.click()}
          >
            ＋ ファイルを選ぶ
          </button>
        )}

        {files.length > 0 && (
          <p style={{ marginTop: 12 }}>
            {busy ? `アップロード中… (${done}/${files.length})` : `${files.length} 件を選択中`}
          </p>
        )}
        {busy && (
          <div className="progress">
            <div style={{ width: `${pct}%` }} />
          </div>
        )}
        {error && <p style={{ color: "var(--danger)" }}>{error}</p>}

        <div className="actions">
          {!busy && (
            <button className="btn ghost" onClick={onClose}>
              キャンセル
            </button>
          )}
          <button className="btn primary" onClick={run} disabled={busy || files.length === 0}>
            {busy ? "処理中…" : "アップロード"}
          </button>
        </div>
      </div>
    </div>
  );
}
