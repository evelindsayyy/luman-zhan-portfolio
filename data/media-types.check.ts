// Compile-time checks on the Media type, run by `tsc --noEmit`: a video must
// have a poster and a picture must not. Each @ts-expect-error fails the type
// check if the line below it ever becomes valid.

import type { Media } from "./types.ts"

const base = { src: "/media/x/y", alt: "a description that is long enough", caption: "c", width: 1, height: 1 }

export const checks: Media[] = [
  { ...base, kind: "image" },
  { ...base, kind: "video", poster: "/media/x/p.webp" },
  // @ts-expect-error a video needs a poster
  { ...base, kind: "video" },
  // @ts-expect-error a picture has no poster
  { ...base, kind: "image", poster: "/media/x/p.webp" },
]
