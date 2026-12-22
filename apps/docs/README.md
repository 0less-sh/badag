# @badag/docs

Fumadocs documentation site for Badag, built with Next.js static export and deployed to GitHub Pages.

## Development

From the repository root:

```bash
vp install
vp run @badag/sdk#build
vp run @badag/docs#dev
```

Open [http://localhost:3000/badag/](http://localhost:3000/badag/) for the landing page and [http://localhost:3000/badag/docs/](http://localhost:3000/badag/docs/) for the docs.

The site defaults to a `/badag` base path for GitHub Pages. Override it with `NEXT_PUBLIC_BASE_PATH` (use an empty value for a domain at the site root) and `NEXT_PUBLIC_SITE_URL`.

## Build and deploy

```bash
vp run @badag/sdk#build
vp run @badag/docs#build
```

The static site is written to `apps/docs/out`. The `Docs` GitHub Actions workflow builds and deploys that artifact to GitHub Pages on pushes to `main`.

## Content

- User-facing how-to pages live in `content/docs/`.
- Navigation order is set in `content/docs/meta.json`.
- The landing page is in `components/home-page.tsx`; the starter command tabs are at the top of that file.
- Brand colors and typefaces are in `app/global.css` and `styles/theme.css`.
