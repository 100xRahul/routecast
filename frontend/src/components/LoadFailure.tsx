import { Component, type ReactNode } from 'react'

import { Button } from './ui/Button'

interface Props {
  children: ReactNode
}

/**
 * The plan's views and the map are separate chunks. When one fails to load (a deploy replaced the page's files, the
 * connection dropped) the render that needed it throws, and without a boundary React unmounts the whole app into a
 * blank page. Reloading fetches the current files; the trip is restored from the device.
 */
export class LoadFailure extends Component<Props, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) {
      return this.props.children
    }
    return (
      <main className="grid min-h-dvh place-items-center bg-canvas p-6 text-ink">
        <div role="alert" className="max-w-sm space-y-3">
          <h1 className="text-heading font-semibold">RouteCast could not finish loading</h1>
          <p className="text-ink-2">
            Part of the app did not download, usually because the page is out of date or the connection
            dropped. Your trip details are kept on this device.
          </p>
          <Button
            variant="primary"
            size="lg"
            onPress={() => {
              window.location.reload()
            }}
          >
            Reload
          </Button>
        </div>
      </main>
    )
  }
}
