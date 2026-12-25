# PDF Tools Hub

Free online PDF tools that run entirely in your browser — files are never uploaded.

**Live site:** https://huain12.github.io/pdf-tools/

## Tools (13)
Merge PDF · Split PDF · PDF to JPG · JPG to PDF · PNG to PDF · Image to PDF ·
Rotate PDF · Delete PDF Pages · Reorder PDF Pages · Extract PDF Pages ·
Add Page Numbers · Add PDF Watermark · PDF Compressor

## Tech
Pure HTML/CSS/vanilla JS. Libraries vendored in `assets/vendor/`:
- pdf-lib 1.17.1 (MIT) — PDF creation/editing
- PDF.js 3.11.174 (Apache-2.0, Mozilla) — rendering/thumbnails
See `THIRD-PARTY-LICENSES.md`. No backend, no login, no paid APIs.

## Structure
```
index.html            homepage (search + tool grid)
tools/*.html          one indexable page per tool
assets/css/style.css  assets/js/app.js  assets/js/ads-config.js
assets/vendor/        pdf-lib + PDF.js (+ worker)
sitemap.xml robots.txt 404.html favicon.svg
about/contact/privacy-policy/terms/disclaimer .html
```

## Deployment (GitHub Pages)
1. Create public repo `pdf-tools`, add `.github/workflows/extract.yml`
   (unzips `pdf-tools.zip` to repo root, deletes zip, commits).
2. Upload `pdf-tools.zip` to repo root; workflow extracts it.
3. Settings → Pages → Deploy from branch `main`, folder `/ (root)`.
4. Verify https://huain12.github.io/pdf-tools/ loads and a tool processes a file.

## Google Search Console
1. https://search.google.com/search-console → Add property (URL prefix)
   `https://huain12.github.io/pdf-tools/`
2. Verify with the HTML file method: download the `googleXXXX.html` file,
   add it to the repo root, redeploy, then click Verify.
3. Sitemaps → submit `sitemap.xml`.

## Bing Webmaster Tools
1. https://www.bing.com/webmasters → Import from Google Search Console
   (fastest), or add the site and verify with the XML/HTML file method.
2. Sitemaps → submit `https://huain12.github.io/pdf-tools/sitemap.xml`.

## Adsterra
Ads are configured centrally in `assets/js/ads-config.js` (existing publisher
codes: 10 iframe-isolated banner slots per page + Popunder + Social Bar).
To change codes, edit that one file. Ads are placed away from upload/download
buttons; there are no fake download buttons. No Monetag is used.

## Analytics
Google Analytics 4 measurement ID is in each page `<head>`.
