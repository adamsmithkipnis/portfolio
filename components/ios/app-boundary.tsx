"use client";

import { Component, type ReactNode } from "react";

interface AppBoundaryProps {
  appName: string;
  children: ReactNode;
}

/**
 * Keeps one app's crash inside that app. Without it an error anywhere in an
 * app takes the whole simulated phone down with it; with it the app's screen
 * says so, and the Home Screen and every other app carry on.
 */
export class AppBoundary extends Component<AppBoundaryProps, { failed: boolean; reason: string }> {
  state = { failed: false, reason: "" };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, reason: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown) {
    console.error(`[ios] ${this.props.appName} failed`, error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        data-testid="ios-app-failed"
        className="flex h-full flex-col items-center justify-center gap-4 bg-ios-system-background p-8 text-center font-ios text-ios-label"
      >
        <p className="text-ios-headline">{this.props.appName} couldn’t open</p>
        <p className="text-ios-subheadline text-ios-secondary-label">Something went wrong inside the app. The rest of the phone still works.</p>
        <button
          type="button"
          className="min-h-11 rounded-full bg-ios-secondary-system-fill px-5 text-ios-headline text-ios-system-blue"
          onClick={() => this.setState({ failed: false, reason: "" })}
        >
          Try Again
        </button>
        {/* What failed, small: a crash seen on a phone has no console to read. */}
        {this.state.reason ? (
          <p className="max-w-full break-words text-ios-caption2 text-ios-tertiary-label" data-testid="ios-app-failed-reason">
            {this.state.reason}
          </p>
        ) : null}
      </div>
    );
  }
}
