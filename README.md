# Yuhang Pan Personal Website

Academic personal website for Yuhang Pan.

## Local Preview

Open `index.html` directly in a browser, or run:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Deploy With Netlify

1. Push this repository to GitHub.
2. In Netlify, choose **Add new site** -> **Import an existing project**.
3. Select this GitHub repository.
4. Use these settings:
   - Build command: leave blank
   - Publish directory: `.`
5. Add your custom domain in Netlify after the first deploy succeeds.

This repository is already connected to Netlify. For routine updates, commit changes on
`main` and push them to `origin`; Netlify will publish the repository root automatically.

## Design Archive

The site design immediately before the August 2026 redesign is preserved in the Git branch
`archive/pre-redesign-2026-08-23`.

## Next Edits

- Replace or refine bio, affiliation, and email if needed.
- Add `assets/cv.pdf`.
- Add a profile photo.
- Add final paper links, Google Scholar link, and office-hour booking link.

## AI classroom submissions

The three AI experiments in Research Demos collect up to 20 rounds per submission. In the Netlify project, open **Blobs → ai-classroom-rounds → rounds**. The three subfolders are `fixed-sharing`, `variable-sharing`, and `fruit-budget`. Each JSON file contains a server timestamp and an array of round records. Older submissions contain a single record. Group observations by participation code, platform, model version, experiment and round. Each group enters its own prompt template, AI type, and optional model version once per experiment. These values carry over when the group adds more rounds on the same page and appear in every exported round. Submissions are accessible through the site's Netlify account. Synthetic deployment checks use a separate `checks` folder.

For a private CSV export, run `npm ci` in a local checkout, supply the project ID and a Netlify access token through `NETLIFY_SITE_ID` and `NETLIFY_AUTH_TOKEN`, then run `node tools/export-ai-rounds.mjs /absolute/private/path/rounds.csv`. Choose a new file outside the website directory. The export writes one row per round and excludes deployment checks.
