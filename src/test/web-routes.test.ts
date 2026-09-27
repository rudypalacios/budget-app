import { readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';

// Guards web deep links on Vercel (see CLAUDE.md "Web routes on Vercel").
//
// The static web export writes one HTML file per screen. vercel.json's
// cleanUrls serves those files for their URLs, and its catch-all rewrite
// hands every other URL (ids like /categories/<id>/edit, unknown paths) to
// the app shell, whose client router then renders the right screen. Both
// settings must stay, and every screen must be listed below: adding a
// route file under src/app without listing it here fails this test, as a
// reminder to check that the new URL loads on refresh in a Vercel preview.

// Every URL the app can show, as expo-router derives it from src/app.
const WEB_ROUTES = [
  '/',
  '/archive',
  '/budget',
  '/categories',
  '/categories/[id]/edit',
  '/categories/new',
  '/currencies',
  '/expenses',
  '/expenses/[id]/edit',
  '/expenses/new',
  '/history',
  '/income',
  '/income/[id]/edit',
  '/income/new',
  '/login',
  '/payments/quick-expense',
  '/recurring-expenses/[id]/edit',
  '/recurring-groups',
  '/recurring-incomes/[id]/edit',
  '/settings',
  '/trash',
];

const APP_DIR = join(__dirname, '..', 'app');

function listRouteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) return listRouteFiles(fullPath);
    return entry.name.endsWith('.tsx') ? [fullPath] : [];
  });
}

// "(tabs)/settings.tsx" -> "/settings", "categories/index.tsx" ->
// "/categories". Layouts and special files (_layout, +html, +not-found)
// aren't screens with a URL of their own.
function toUrl(file: string): string | null {
  const segments = relative(APP_DIR, file)
    .replace(/\.tsx$/, '')
    .split(/[\\/]/);
  const name = segments[segments.length - 1];
  if (name.startsWith('_') || name.startsWith('+')) return null;
  const urlSegments = segments.filter(
    (segment) => !(segment.startsWith('(') && segment.endsWith(')')) && segment !== 'index',
  );
  return '/' + urlSegments.join('/');
}

describe('web routes', () => {
  it('lists every screen under src/app', () => {
    const actual = listRouteFiles(APP_DIR)
      .map(toUrl)
      .filter((url): url is string => url !== null)
      .sort();
    expect(actual).toEqual([...WEB_ROUTES].sort());
  });

  it('keeps vercel.json serving deep links: clean URLs plus the catch-all rewrite', () => {
    const config = JSON.parse(readFileSync(join(__dirname, '..', '..', 'vercel.json'), 'utf8'));
    expect(config.cleanUrls).toBe(true);
    expect(config.rewrites).toContainEqual({ source: '/(.*)', destination: '/' });
  });
});
