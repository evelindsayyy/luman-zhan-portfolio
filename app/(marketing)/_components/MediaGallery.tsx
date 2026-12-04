"use client"

import Image from "next/image"
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react"

import type { Media } from "@/data/types"
import { clipShouldPlay, isBackdropClick, wantsToPlay } from "@/lib/media"

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)"
/** Rendered width of the detail panel at its widest (about 826px), for next/image's srcset. */
const PANEL_SIZES = "(max-width: 900px) 100vw, 830px"
const THUMB_SIZES = "160px"
/** The tab of the shown role or project, else the shown section's tab. */
const SELECTED_TABS = ['.pf .roles [role="tab"][aria-selected="true"]', '.pf .tabs [role="tab"][aria-selected="true"]']

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/**
 * True when the visitor asked the system for less motion. The server cannot
 * know, so it assumes less motion: nothing starts playing or downloading
 * before the browser has answered.
 */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  )
}

/** Whether the element is at least partly inside the viewport. */
function useOnScreen(ref: RefObject<HTMLElement>): boolean {
  const [onScreen, setOnScreen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === "undefined") {
      setOnScreen(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return onScreen
}

// A looping clip that plays like a GIF, with the pause button WCAG asks for on
// anything that moves for more than five seconds. Visitors who asked for less
// motion get the still poster until they press play. It only plays while on
// screen and not hidden under the full-size viewer.
function LoopingVideo({ m, reducedMotion, covered }: { m: Media; reducedMotion: boolean; covered: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [choice, setChoice] = useState<boolean | null>(null)
  const wanted = wantsToPlay(choice, reducedMotion)
  const onScreen = useOnScreen(ref)
  const play = clipShouldPlay({ wanted, visible: onScreen, covered })

  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (!play) {
      video.pause()
      return
    }
    video.play().catch((err: unknown) => {
      const name = err instanceof DOMException ? err.name : ""
      // A pause right after play() aborts it; that is expected, not a failure.
      if (name === "AbortError") return
      // The browser refused to autoplay (e.g. iOS Low Power Mode): show "Play".
      if (name === "NotAllowedError") setChoice(false)
      else console.warn("demo clip could not play", m.src, err)
    })
  }, [play, m.src])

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
        preload={wanted ? "metadata" : "none"}
        aria-label={m.alt}
      />
      <button
        type="button"
        className="ctrl"
        aria-label={wanted ? "Pause the clip" : "Play the clip"}
        onClick={() => setChoice(!wanted)}
      >
        {wanted ? (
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

/** Moves focus to the selected tab, for when the open viewer disappears with its panel. */
function focusSelectedTab() {
  for (const selector of SELECTED_TABS) {
    const tab = document.querySelector<HTMLElement>(selector)
    if (tab) {
      tab.focus()
      return
    }
  }
}

// The full-size viewer. The close button comes first, so it gets focus on
// opening and reading on from it reaches the picture. A click closes it only
// when it presses and releases on the backdrop as a single click.
function MediaViewer({
  dialogRef,
  shown,
  title,
  reducedMotion,
  onClosed,
}: {
  dialogRef: RefObject<HTMLDialogElement>
  shown: Media | null
  title: string
  reducedMotion: boolean
  onClosed: () => void
}) {
  const downOnBackdrop = useRef(false)
  const close = () => dialogRef.current?.close()

  return (
    <dialog
      ref={dialogRef}
      className="viewer"
      aria-label={shown ? shown.caption : `${title} demo`}
      onClose={onClosed}
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        const upOnBackdrop = e.target === e.currentTarget
        if (isBackdropClick({ downOnBackdrop: downOnBackdrop.current, upOnBackdrop, clickCount: e.detail })) close()
      }}
    >
      <button type="button" className="close" aria-label="Close" onClick={close}>
        ×
      </button>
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
            <Image
              src={shown.src}
              alt={shown.alt}
              width={shown.width}
              height={shown.height}
              sizes={`min(92vw, ${shown.width}px)`}
            />
          )}
          <figcaption>{shown.caption}</figcaption>
        </figure>
      )}
    </dialog>
  )
}

// The demos for one role or project: the first shown large, the rest as
// thumbnails. Any of them opens full size in a dialog; Esc, the close button
// or a click outside closes it, and focus goes back to what opened it.
export default function MediaGallery({ media, title }: { media: readonly Media[]; title: string }) {
  const reducedMotion = usePrefersReducedMotion()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const isOpenRef = useRef(false)
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  // Open the dialog once its content is rendered, so it is announced with the
  // picture's caption and not an empty frame.
  useLayoutEffect(() => {
    isOpenRef.current = openIndex !== null
    const dialog = dialogRef.current
    if (openIndex !== null && dialog && !dialog.open) dialog.showModal()
  }, [openIndex])

  // Back/forward can swap the panel while the viewer is open; the opener goes
  // with it, so focus moves to the tab instead of falling to the page body.
  useEffect(() => () => {
    if (isOpenRef.current) focusSelectedTab()
  }, [])

  if (media.length === 0) return null
  const [main, ...rest] = media
  const shown = openIndex === null ? null : media[openIndex]

  const open = (index: number, opener: HTMLElement) => {
    openerRef.current = opener
    setOpenIndex(index)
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
              <LoopingVideo m={main} reducedMotion={reducedMotion} covered={openIndex !== null} />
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

      <MediaViewer
        dialogRef={dialogRef}
        shown={shown}
        title={title}
        reducedMotion={reducedMotion}
        onClosed={onClosed}
      />
    </section>
  )
}
