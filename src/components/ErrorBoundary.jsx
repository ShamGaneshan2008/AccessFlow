import { Component } from 'react';
import { recordOutcome } from '../lib/diagnostics';
import { Feedback } from './Common';

export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    recordOutcome('Workspace rendering', performance.now(), { code: 'render-failure' });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="center-main" id="main"><section className="state-panel">
      <h1>AccessFlow could not open this page</h1>
      <Feedback>Reload to reconnect and recover your session.</Feedback>
      <button className="button primary" type="button" onClick={() => window.location.reload()}>Reload AccessFlow</button>
    </section></main>;
  }
}
