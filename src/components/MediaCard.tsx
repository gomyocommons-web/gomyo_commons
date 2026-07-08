import { isFolder, isVideo, sizedThumb, type DriveItem } from "../drive/api";
import { formatBytes, formatDuration } from "../lib/format";

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
    <path d="M5 12l5 5L20 6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

interface Props {
  item: DriveItem;
  selected: boolean;
  selectionMode: boolean;
  onOpen: (item: DriveItem) => void;
  onToggleSelect: (item: DriveItem) => void;
}

export function MediaCard({ item, selected, selectionMode, onOpen, onToggleSelect }: Props) {
  const folder = isFolder(item);
  const video = isVideo(item);
  const thumb = sizedThumb(item.thumbnailLink, 400);

  function handleClick() {
    if (selectionMode && !folder) onToggleSelect(item);
    else onOpen(item);
  }

  return (
    <div
      className={`card ${folder ? "folder" : ""} ${selected ? "selected" : ""}`}
      onClick={handleClick}
    >
      {!folder && (
        <div
          className={`check ${selected ? "on" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(item);
          }}
        >
          {selected && <CheckIcon />}
        </div>
      )}
      <div className="thumb">
        {folder ? (
          <span className="glyph">📁</span>
        ) : thumb ? (
          <img
            src={thumb}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
              (e.currentTarget.parentElement!.querySelector(
                ".glyph"
              ) as HTMLElement)!.style.display = "block";
            }}
          />
        ) : null}
        {!folder && (
          <span className="glyph" style={{ display: thumb ? "none" : "block" }}>
            {video ? "🎬" : "🖼"}
          </span>
        )}
      </div>
      {video && item.videoMediaMetadata?.durationMillis && (
        <span className="badge">{formatDuration(item.videoMediaMetadata.durationMillis)}</span>
      )}
      <div className="meta">
        <div className="name">{item.name}</div>
        {!folder && item.size && <div className="sub">{formatBytes(item.size)}</div>}
      </div>
    </div>
  );
}
