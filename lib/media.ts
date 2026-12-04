// Rules for the demo media gallery, kept apart from React so they can be tested.

/**
 * Whether the visitor wants a looping clip to play. `choice` is their own
 * press of play or pause (null until they press one); before that, clips play
 * unless the system asks for less motion.
 */
export function wantsToPlay(choice: boolean | null, reducedMotion: boolean): boolean {
  return choice ?? !reducedMotion
}

/** A wanted clip plays only while it is on screen and not hidden under the viewer. */
export function clipShouldPlay({
  wanted,
  visible,
  covered,
}: {
  wanted: boolean
  visible: boolean
  covered: boolean
}): boolean {
  return wanted && visible && !covered
}

/**
 * A click closes the viewer only when the press and the release both land on
 * the backdrop, and only for a single click: the second click of a
 * double-click that opened the viewer, or a text-selection drag that ends
 * outside the picture, must not close it.
 */
export function isBackdropClick({
  downOnBackdrop,
  upOnBackdrop,
  clickCount,
}: {
  downOnBackdrop: boolean
  upOnBackdrop: boolean
  clickCount: number
}): boolean {
  return downOnBackdrop && upOnBackdrop && clickCount <= 1
}
