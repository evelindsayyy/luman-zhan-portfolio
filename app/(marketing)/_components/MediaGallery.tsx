"use client"

import Image from "next/image"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"

import type { Media } from "@/data/types"

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"
/** Rendered width of the detail panel at its widest, for next/image's srcset. */
const PANEL_SIZES = "(max-width: 900px) 100vw, 720px"
const THUMB_SIZES = "160px"

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/** True when the visitor asked the system for less motion. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  )
}

// A looping clip that plays like a GIF, with the pause button WCAG asks for on
// anything that moves for more than five seconds. Visitors who asked for
// less motion get the still poster until they press play.
function LoopingVideo({ m, reducedMotion }: { m: Media; reducedMotion: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(!reducedMotion)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (playing) video.play().catch(() => setPlaying(false))
    else video.pause()
  }, [playing])

  useEffect(() => {
    if (reducedMotion) setPlaying(false)
  }, [reducedMotion])

  return (
    <>
      <video
        ref={ref}
        src={m.src}
        poster={m.poster}
        width={m.width}
        height={m.height}
        muted
        loop
        playsInline
        preload={reducedMotion ? "none" : "metadata"}
        aria-label={m.alt}
      />
      <button
        type="button"
        className="ctrl"
        aria-label={playing ? "Pause the clip" : "Play the clip"}
        onClick={() => setPlaying((p) => !p)}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
          </svg>
        )}
      </button>
    </>
  )
}

// The picture's alt text names its button, so screen readers hear what the
// picture shows; this hidden prefix says what pressing it does.
function OpenLabel() {
  return <span className="sr-only">Open full size: </span>
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
    </svg>
  )
}

// The demos for one role or project: the first shown large, the rest as
// thumbnails. Any of them opens full size in a dialog; Esc, the close button
// or a click outside closes it, and focus goes back to what opened it.
export default function MediaGallery({ media, title }: { media: readonly Media[]; title: string }) {
  const reducedMotion = usePrefersReducedMotion()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  if (media.length === 0) return null
  const [main, ...rest] = media
  const shown = openIndex === null ? null : media[openIndex]

  const open = (index: number, opener: HTMLElement) => {
    openerRef.current = opener
    setOpenIndex(index)
    dialogRef.current?.showModal()
  }
  const onClosed = () => {
    setOpenIndex(null)
    openerRef.current?.focus()
  }

  return (
    <section className="media" aria-label={`${title} demo`}>
      <figure>
        <div className="main">
          {main.kind === "video" ? (
            <>
              <LoopingVideo m={main} reducedMotion={reducedMotion} />
              <button
                type="button"
                className="ctrl expand"
                aria-label={`Open full size: ${main.caption}`}
                onClick={(e) => open(0, e.currentTarget)}
              >
                <ExpandIcon />
              </button>
            </>
          ) : (
            <button type="button" className="open" onClick={(e) => open(0, e.currentTarget)}>
              <OpenLabel />
              <Image src={main.src} alt={main.alt} width={main.width} height={main.height} sizes={PANEL_SIZES} />
            </button>
          )}
        </div>
        <figcaption>{main.caption}</figcaption>
      </figure>

      {rest.length > 0 && (
        <ul className="thumbs">
          {rest.map((m, i) => (
            <li key={m.src}>
              <button type="button" onClick={(e) => open(i + 1, e.currentTarget)}>
                <OpenLabel />
                <Image
                  src={m.poster ?? m.src}
                  alt={m.alt}
                  width={m.width}
                  height={m.height}
                  sizes={THUMB_SIZES}
                />
                {m.kind === "video" && (
                  <span className="badge" aria-hidden="true">
                    ▶
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <dialog
        ref={dialogRef}
        className="viewer"
        aria-label={shown ? shown.caption : `${title} demo`}
        onClose={onClosed}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialogRef.current?.close()
        }}
      >
        {shown && (
          // As wide as the screen allows, never wider than the file itself.
          <figure style={{ width: `min(92vw, ${shown.width}px)` }}>
            {shown.kind === "video" ? (
              <video
                src={shown.src}
                poster={shown.poster}
                width={shown.width}
                height={shown.height}
                muted
                loop
                playsInline
                controls
                autoPlay={!reducedMotion}
                aria-label={shown.alt}
              />
            ) : (
              <Image src={shown.src} alt={shown.alt} width={shown.width} height={shown.height} sizes="92vw" />
            )}
            <figcaption>{shown.caption}</figcaption>
          </figure>
        )}
        <button type="button" className="close" aria-label="Close" onClick={() => dialogRef.current?.close()}>
          ×
        </button>
      </dialog>
    </section>
  )
}
