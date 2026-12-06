/** The nearest ancestor that scrolls vertically: the panel or the sheet's own scroller. */
export function scrollParent(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return node
    }
  }
  return null
}

/**
 * Brings an element to the top of its own scroller. `scrollIntoView` also scrolls every clipped ancestor, which
 * slid the phone sheet off the screen, so only the scroller moves.
 */
export function scrollToTop(element: HTMLElement, behavior: ScrollBehavior = 'auto'): void {
  const scroller = scrollParent(element)
  if (scroller) {
    const top =
      element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
    scroller.scrollTo({ top, behavior })
  }
}

/** Scrolls only the scroller, the least that makes the element fully visible. */
export function scrollIntoScroller(element: HTMLElement): void {
  const scroller = scrollParent(element)
  if (!scroller) {
    return
  }
  const box = element.getBoundingClientRect()
  const view = scroller.getBoundingClientRect()
  if (box.top < view.top) {
    scroller.scrollTop += box.top - view.top
  } else if (box.bottom > view.bottom) {
    scroller.scrollTop += Math.min(box.bottom - view.bottom, box.top - view.top)
  }
}
