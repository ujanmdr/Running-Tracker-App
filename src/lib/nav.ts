import { router, type Href } from 'expo-router';

/** Go back, or to `fallback` when the page was opened directly (reload or link) and has no history. */
export function goBack(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
