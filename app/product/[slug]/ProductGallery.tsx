"use client";

import { useRef, useState } from "react";

function demoFrame(url: string) {
  const youtube = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?.*?v=|shorts\/))([\w-]{11})/);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}`;
  const loom = url.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9]+)/);
  if (loom) return `https://www.loom.com/embed/${loom[1]}`;
  const vimeo = url.match(/vimeo\.com\/(?:[^?#]*\/)?(\d+)/);
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : null;
}

export default function ProductGallery({ name, screenshots, video }: { name: string; screenshots: string[]; video: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState<string[]>([]);
  const [selected, setSelected] = useState("");
  const [playing, setPlaying] = useState(false);
  const images = screenshots.filter(src => src && !failed.includes(src));
  const current = images.includes(selected) ? selected : images[0];
  const index = images.indexOf(current);
  const frame = video && demoFrame(video);
  const step = (offset: number) => {
    setPlaying(false);
    setSelected(images[(index + offset + images.length) % images.length]);
  };
  const remove = (src: string) => setFailed(list => list.includes(src) ? list : [...list, src]);
  if (!current && !video) return null;
  const controls = images.length > 1 && (
    <div className="flex items-center gap-2 tabular-nums text-xs">
      <button type="button" aria-label="Previous screenshot" onClick={() => step(-1)} className="size-9 cursor-pointer rounded-full border border-hairline hover:border-signal text-lg">←</button>
      <span aria-live="polite">{index + 1} / {images.length}</span>
      <button type="button" aria-label="Next screenshot" onClick={() => step(1)} className="size-9 cursor-pointer rounded-full border border-hairline hover:border-signal text-lg">→</button>
    </div>
  );
  const alt = `${name} screenshot ${index + 1} of ${images.length}`;
  return (
    <section aria-label="Product media" className={current || playing ? "space-y-3" : "flex justify-start -mt-2"}
      onKeyDown={event => {
        if (images.length < 2 || playing) return;
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "ArrowRight") step(1);
      }}>
      {playing && video ? (
        frame ? <iframe src={frame} title={`${name} demo`} allowFullScreen className="block w-full aspect-video rounded-2xl bg-black" />
          : <video controls src={video} className="block w-full aspect-video rounded-2xl bg-black" onError={() => { setPlaying(false); setFailed(list => [...list, video]); }} />
      ) : current && (
        <button type="button" onClick={() => dialog.current?.showModal()} aria-label={`Enlarge ${alt}`}
          className="group relative block cursor-zoom-in overflow-hidden w-full aspect-video rounded-2xl border border-hairline bg-surface">
          <img src={current} alt={alt} className="size-full object-contain" onError={() => remove(current)}
            ref={img => { if (img?.complete && !img.naturalWidth) remove(current); }} />
          <span aria-hidden className="absolute right-3 bottom-3 size-9 grid place-items-center rounded-xl bg-black/65 text-white group-hover:bg-black/80">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/></svg>
          </span>
        </button>
      )}
      {(images.length > 1 || video) && <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 items-center max-w-full overflow-x-auto py-0.5">
          {video && (frame || (/\.(mp4|webm|mov)(\?|#|$)/i.test(video) && !failed.includes(video))
            ? <button type="button" aria-pressed={playing} onClick={() => setPlaying(!playing)} className="inline-flex h-10 items-center gap-2 px-3 border border-hairline rounded-xl text-xs font-semibold text-ink bg-card hover:text-signal hover:border-signal/50 shrink-0 cursor-pointer">{playing ? "Close demo" : <><span aria-hidden className="text-signal">▶</span>Watch demo</>}</button>
            : <a href={video} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-signal whitespace-nowrap">Watch demo ↗</a>)}
          {(images.length > 1 || video) && images.map((src, i) => (
            <button key={src} type="button" aria-label={`Show screenshot ${i + 1}`} aria-pressed={!playing && src === current}
              onClick={() => { setSelected(src); setPlaying(false); }}
              className="w-16 h-10 rounded-lg p-0.5 border border-hairline aria-pressed:border-signal hover:border-signal/60 shrink-0 cursor-pointer">
              <img src={src} loading="lazy" alt="" className="size-full rounded-md object-cover" onError={() => remove(src)} />
            </button>
          ))}
        </div>
        {!playing && controls}
      </div>}
      {current && <dialog ref={dialog} aria-label={`${name} screenshots`} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        className="m-auto rounded-2xl bg-card text-ink w-[94vw] max-w-6xl backdrop:bg-black/80 p-3">
        <div className="flex items-center justify-between gap-3 mb-3">
          <span className="text-sm font-semibold truncate">{name}</span>
          {controls}
          <button type="button" aria-label="Close gallery" onClick={() => dialog.current?.close()} className="shrink-0 size-9 rounded-full bg-surface cursor-pointer">✕</button>
        </div>
        <img src={current} alt={alt} className="w-full max-h-[77dvh] object-contain rounded-xl" />
      </dialog>}
    </section>
  );
}
