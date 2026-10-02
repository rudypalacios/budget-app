import { router, type Href } from 'expo-router';

// THE way to leave a screen — never call router.back() directly (lint
// forbids it outside this file).
//
// Every screen has a route it belongs to, and leaving it must always be able
// to land there. A bare "go back" only works while the navigation history
// holds the previous page, and on web anyone can reload a screen or open its
// URL directly, which empties that history — router.back() then silently does
// nothing and the user is stranded (found when "Discard" on the income form
// appeared dead). So `fallbackHref` is required: it is where the user lands
// when there is nothing to go back to. Pick the screen the user would
// naturally come from, e.g. '/income' for the new-income form, '/settings'
// for a Settings sub-screen.
export function goBack(fallbackHref: Href) {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallbackHref);
  }
}
