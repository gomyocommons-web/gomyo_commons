// 五名コモンズ_photocloud 設定
// ----------------------------------------------------------------------------
// ここだけ書き換えれば運用開始できます（コードの他の場所は触らなくてOK）。
//
// 1) GOOGLE_CLIENT_ID
//    Google Cloud で作成した OAuth 2.0 クライアントID（種類: ウェブアプリケーション）。
//    末尾が「...apps.googleusercontent.com」の文字列。
//    ※クライアントID はブラウザに出てOKな公開情報です（クライアントシークレットは使いません）。
//
// 2) ALLOWED_EMAILS
//    ログインを許可する五名コモンズメンバーの Google アカウント（Gmail 等）。
//    ここに無いメールでログインすると、写真・動画は一切表示されません。
//
// 3) DRIVE_ROOT_NAME
//    gomyo.commons の Google Drive に作った、写真・動画の親フォルダ名。
// ----------------------------------------------------------------------------

export const GOOGLE_CLIENT_ID =
  "45605835726-f5q979ff6fcnj7s61eb6rtd9rsebpsfr.apps.googleusercontent.com";

// Drive 上のルートフォルダ名（photo-sorter の出力先と一致させる）
export const DRIVE_ROOT_NAME = "五名コモンズ";

// （推奨）ルートフォルダの ID を指定すると、同名フォルダの取り違えを防げます。
// Drive でフォルダを開いた時の URL 末尾（.../folders/★★★）が ID です。
// 空のままなら DRIVE_ROOT_NAME で名前検索します。
export const DRIVE_ROOT_ID = "";

// ログインを許可するメンバーのメールアドレス（小文字で記載）
export const ALLOWED_EMAILS: string[] = [
  "gomyo.commons@gmail.com",
  "a.m.1017.4356@gmail.com",
];

// Drive の「原本 / 編集後」区分フォルダ名（photo-sorter と一致させる）
export const KIND_FOLDERS = {
  original: "原本",
  edited: "編集後",
} as const;

// このアプリで使う Google OAuth スコープ。
// drive.readonly では削除・アップロードができないため、フル drive を使用（共有フォルダ内のみ操作）。
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
