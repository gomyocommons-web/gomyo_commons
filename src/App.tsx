import { useCallback, useEffect, useMemo, useState } from "react";
import { Login } from "./components/Login";
import { MediaCard } from "./components/MediaCard";
import { Preview } from "./components/Preview";
import { Uploader } from "./components/Uploader";
import { signOut, type Session } from "./auth/google";
import {
  createShareLink,
  downloadBlob,
  findRootFolder,
  isFolder,
  listChildren,
  trashFile,
  type DriveItem,
} from "./drive/api";
import { downloadItemsAsZip, saveBlob } from "./lib/zip";
import { DRIVE_ROOT_NAME } from "./config";

interface Crumb {
  id: string;
  name: string;
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [stack, setStack] = useState<Crumb[]>([]);
  const [items, setItems] = useState<DriveItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<Record<string, DriveItem>>({});
  const [preview, setPreview] = useState<DriveItem | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);

  const current = stack[stack.length - 1];
  const selCount = Object.keys(selected).length;
  const selectionMode = selCount > 0;

  const showToast = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3200);
  }, []);

  /** トークンを取り出す。期限切れ or 401 なら再ログインへ誘導。 */
  const token = session?.accessToken ?? "";

  const handleAuthError = useCallback(
    (e: unknown) => {
      if (e && typeof e === "object" && (e as any).code === 401) {
        signOut(session);
        setSession(null);
        setStack([]);
        showToast("ログインの有効期限が切れました。再度ログインしてください。", true);
        return true;
      }
      return false;
    },
    [session, showToast]
  );

  // サインイン後、ルートフォルダ（五名コモンズ）を解決
  async function onSignedIn(s: Session) {
    setSession(s);
    setLoading(true);
    setError(null);
    try {
      const root = await findRootFolder(s.accessToken);
      if (!root) {
        setError(
          `Google ドライブに「${DRIVE_ROOT_NAME}」フォルダが見つかりませんでした。` +
            `管理者にフォルダ共有を依頼してください。`
        );
        setStack([]);
      } else {
        setStack([{ id: root.id, name: root.name }]);
      }
    } catch (e) {
      if (!handleAuthError(e))
        setError(e instanceof Error ? e.message : "フォルダの取得に失敗しました。");
    } finally {
      setLoading(false);
    }
  }

  const loadCurrent = useCallback(async () => {
    if (!current || !token) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listChildren(token, current.id);
      setItems(list);
    } catch (e) {
      if (!handleAuthError(e))
        setError(e instanceof Error ? e.message : "一覧の取得に失敗しました。");
    } finally {
      setLoading(false);
    }
  }, [current, token, handleAuthError]);

  useEffect(() => {
    loadCurrent();
    setSelected({});
  }, [loadCurrent]);

  function openItem(item: DriveItem) {
    if (isFolder(item)) setStack((s) => [...s, { id: item.id, name: item.name }]);
    else setPreview(item);
  }

  function toggleSelect(item: DriveItem) {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[item.id]) delete next[item.id];
      else next[item.id] = item;
      return next;
    });
  }

  function gotoCrumb(i: number) {
    setStack((s) => s.slice(0, i + 1));
  }

  async function doZipDownload() {
    const list = Object.values(selected);
    if (!list.length) return;
    setBusyMsg("ダウンロードを準備中…");
    try {
      if (list.length === 1) {
        // 1件は zip 化せず直接DL（大容量動画をメモリに全展開しないため）
        const it = list[0];
        setBusyMsg(`ダウンロード中…（${it.name}）`);
        const blob = await downloadBlob(token, it.id);
        saveBlob(blob, it.name);
        showToast("ダウンロードしました。");
      } else {
        await downloadItemsAsZip(
          token,
          list,
          `${current?.name || DRIVE_ROOT_NAME}.zip`,
          current?.name,
          (done, total, name) => setBusyMsg(`ダウンロード中… ${done}/${total}（${name}）`)
        );
        showToast(`${list.length} 件を zip でダウンロードしました。`);
      }
      setSelected({});
    } catch (e) {
      if (!handleAuthError(e))
        showToast(e instanceof Error ? e.message : "ダウンロードに失敗しました。", true);
    } finally {
      setBusyMsg(null);
    }
  }

  async function doDelete() {
    const list = Object.values(selected);
    setConfirmDelete(false);
    setBusyMsg(`削除中… (0/${list.length})`);
    try {
      let n = 0;
      for (const it of list) {
        await trashFile(token, it.id);
        n += 1;
        setBusyMsg(`削除中… (${n}/${list.length})`);
      }
      showToast(`${list.length} 件をゴミ箱に移動しました。`);
      setSelected({});
      await loadCurrent();
    } catch (e) {
      if (!handleAuthError(e)) showToast(e instanceof Error ? e.message : "削除に失敗しました。", true);
    } finally {
      setBusyMsg(null);
    }
  }

  async function doShare(item: DriveItem) {
    setBusyMsg("共有リンクを作成中…");
    try {
      const url = await createShareLink(token, item.id);
      setShareUrl(url);
    } catch (e) {
      if (!handleAuthError(e))
        showToast(e instanceof Error ? e.message : "共有リンクの作成に失敗しました。", true);
    } finally {
      setBusyMsg(null);
    }
  }

  const folders = useMemo(() => items.filter(isFolder), [items]);
  const files = useMemo(() => items.filter((i) => !isFolder(i)), [items]);

  if (!session) return <Login onSignedIn={onSignedIn} />;

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">
          五名コモンズ_photocloud
          <small>写真・動画クラウド</small>
        </div>
        <div className="spacer" />
        <div className="who">
          {session.picture && <img src={session.picture} alt="" referrerPolicy="no-referrer" />}
          <span>{session.name}</span>
        </div>
        <button
          className="iconbtn"
          onClick={() => {
            signOut(session);
            setSession(null);
            setStack([]);
          }}
        >
          ログアウト
        </button>
      </header>

      <main className="content">
        {/* パンくず */}
        {stack.length > 0 && (
          <nav className="crumbs">
            {stack.map((c, i) => (
              <span key={c.id}>
                {i > 0 && <span className="sep"> / </span>}
                {i < stack.length - 1 ? (
                  <button onClick={() => gotoCrumb(i)}>{c.name}</button>
                ) : (
                  <span className="current">{c.name}</span>
                )}
              </span>
            ))}
          </nav>
        )}

        {error && <div className="center">{error}</div>}

        {loading ? (
          <div className="center">
            <div className="spinner" />
            読み込み中…
          </div>
        ) : !error && items.length === 0 ? (
          <div className="center">このフォルダにはまだ写真・動画がありません。</div>
        ) : (
          <div className="grid">
            {[...folders, ...files].map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                selected={!!selected[item.id]}
                selectionMode={selectionMode}
                onOpen={openItem}
                onToggleSelect={toggleSelect}
              />
            ))}
          </div>
        )}
      </main>

      {/* アップロード FAB（フォルダを開いているときだけ） */}
      {current && !selectionMode && (
        <button className="fab" title="アップロード" onClick={() => setShowUpload(true)}>
          ＋
        </button>
      )}

      {/* 選択ツールバー */}
      {selectionMode && (
        <div className="toolbar">
          <span className="count">{selCount} 件選択</span>
          <button className="btn primary" onClick={doZipDownload}>
            ⬇ 一括DL
          </button>
          {selCount === 1 && (
            <button className="btn" onClick={() => doShare(Object.values(selected)[0])}>
              🔗 共有
            </button>
          )}
          <button className="btn danger" onClick={() => setConfirmDelete(true)}>
            🗑 削除
          </button>
          <button className="btn ghost" onClick={() => setSelected({})}>
            解除
          </button>
        </div>
      )}

      {/* プレビュー */}
      {preview && (
        <Preview
          token={token}
          item={preview}
          onClose={() => setPreview(null)}
          onShare={(it) => {
            setPreview(null);
            doShare(it);
          }}
        />
      )}

      {/* アップロード */}
      {showUpload && current && (
        <Uploader
          token={token}
          parentId={current.id}
          parentName={current.name}
          onClose={() => setShowUpload(false)}
          onDone={(n) => {
            setShowUpload(false);
            showToast(`${n} 件をアップロードしました。`);
            loadCurrent();
          }}
        />
      )}

      {/* 削除確認 */}
      {confirmDelete && (
        <div className="overlay" onClick={() => setConfirmDelete(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{selCount} 件を削除しますか？</h3>
            <p>
              選択したファイルを Google ドライブのゴミ箱に移動します。
              <br />
              ゴミ箱からは一定期間内であれば復元できます。
            </p>
            <div className="actions">
              <button className="btn ghost" onClick={() => setConfirmDelete(false)}>
                キャンセル
              </button>
              <button className="btn danger" onClick={doDelete}>
                ゴミ箱へ移動
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 共有リンク */}
      {shareUrl && (
        <div className="overlay" onClick={() => setShareUrl(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>外部共有リンクを発行しました</h3>
            <p>
              <b style={{ color: "var(--danger)" }}>
                このリンクを知っていれば、五名コモンズ以外の人でも
              </b>
              閲覧・ダウンロードできます。外部の人に成果物を渡す用途にお使いください。
              メンバー同士はログインすればそのまま見られるので、共有リンクは不要です。
              <br />
              取り消したい時は、gomyo.commons の Google ドライブで対象を右クリック →「共有」→
              「リンクを知っている全員」を削除してください。
            </p>
            <div className="sharebox">
              <input readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} />
              <button
                className="btn primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    showToast("リンクをコピーしました。");
                  } catch {
                    showToast("コピーできませんでした。手動で選択してください。", true);
                  }
                }}
              >
                コピー
              </button>
            </div>
            <div className="actions">
              <button className="btn ghost" onClick={() => setShareUrl(null)}>
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ブロッキング処理表示 */}
      {busyMsg && (
        <div className="overlay">
          <div className="modal" style={{ textAlign: "center" }}>
            <div className="spinner" />
            <p style={{ textAlign: "center" }}>{busyMsg}</p>
          </div>
        </div>
      )}

      {toast && <div className={`toast ${toast.err ? "err" : ""}`}>{toast.msg}</div>}
    </div>
  );
}
