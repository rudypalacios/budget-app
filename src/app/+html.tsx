import { ScrollViewStyleReset } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

// Web-only HTML shell for the static export (never runs on native). Same
// head as Expo's default template, plus one fix: on mobile Chrome the
// address bar hides while scrolling, the visible screen grows, but the
// default `height: 100%` on html/body/#root keeps the height from before —
// so the bottom tab bar (anchored to the bottom of #root) floated up and
// content showed underneath it. `100dvh` follows the visible height as the
// browser bars show and hide; browsers without dvh keep the 100% fallback
// from ScrollViewStyleReset.
const DYNAMIC_VIEWPORT_HEIGHT = `
@supports (height: 100dvh) {
  html, body, #root { height: 100dvh; }
}
`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: DYNAMIC_VIEWPORT_HEIGHT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
