import { useEffect, useState } from "react";
import { downloadBlob, isImage, isVideo, type DriveItem } from "../drive/api";
import { saveBlob } from "../lib/zip";

interface Props {
  token: string;
  item: DriveItem;
  onClose: () => void;
  onShare: (item: DriveItem) => void;
}

/** 1ファイルの拡大プレビュー（画像表示・動画再生）。中身は認証付きで取得。 */
export function Preview({ token, item, onClose, onShare }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    (async () => {
      try {
        const blob = await downloadBlob(token, item.id);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "読み込みに失敗しました。");
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [token, item.id]);

  async function handleDownload() {
    setDownloading(true);
    try {
      const blob = await downloadBlob(token, item.id);
      saveBlob(blob, item.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "ダウンロードに失敗しました。");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="preview" onClick={(e) => e.stopPropagation()}>
        {error ? (
          <div className="center" style={{ color: "#eee" }}>
            {error}
          </div>
        ) : !url ? (
          <div className="center" style={{ color: "#eee" }}>
            <div className="spinner" />
            読み込み中…
          </div>
        ) : isImage(item) ? (
          <img src={url} alt={item.name} />
        ) : isVideo(item) ? (
          <video src={url} controls autoPlay playsInline />
        ) : (
          <div className="center" style={{ color: "#eee" }}>プレビューできない形式です。</div>
        )}
        <div className="name">{item.name}</div>
        <div className="bar">
          <button className="btn primary" onClick={handleDownload} disabled={downloading}>
            {downloading ? "保存中…" : "⬇ ダウンロード"}
          </button>
          <button className="btn" onClick={() => onShare(item)}>
            🔗 共有リンク
          </button>
          <button className="btn ghost" style={{ color: "#eee" }} onClick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
