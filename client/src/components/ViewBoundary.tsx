import React from 'react';

export default class ViewBoundary extends React.Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="panel" role="alert">
        Unable to open this view.{' '}
        <button className="action" onClick={() => location.reload()}>
          Reload app
        </button>
      </div>
    );
  }
}
