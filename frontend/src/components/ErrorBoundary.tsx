import { Component, type ReactNode } from 'react'
import { Plate } from './Plate'

/** Keeps a fault in one page from blanking the whole app: the tabs stay, and the page can be opened again. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <Plate>
        <div className="notice" role="alert">
          <p><span className="label late">This page stopped</span> {this.state.error.message}</p>
          <p>Saved data is not affected. <button className="btn" type="button" onClick={() => this.setState({ error: null })}>Open it again</button></p>
        </div>
      </Plate>
    )
  }
}
