import React from "react";

interface Props {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div style={{ padding: 24, color: "#EF4444", fontFamily: "monospace" }}>
          <h3>⚠️ Component Error</h3>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>
            {this.state.error?.message}
          </pre>
          <button
            onClick={this.handleRetry}
            style={{
              marginTop: 12,
              padding: "8px 16px",
              background: "#3B82F6",
              color: "white",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              fontSize: 14,
            }}
          >
            🔄 Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
