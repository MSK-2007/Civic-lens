# CivicLens — Google Search Console & Bing Webmaster Setup Guide

- **Production Domain:** `https://civiclenssd.vercel.app/`
- **Sitemap URL:** `https://civiclenssd.vercel.app/sitemap.xml`
- **Robots URL:** `https://civiclenssd.vercel.app/robots.txt`
- **Open Graph Preview:** `https://civiclenssd.vercel.app/opengraph-image`

> [!NOTE]
> Adding metadata, structured data, `robots.txt`, and `sitemap.xml` ensures search engines can crawl and understand CivicLens accurately, **but does not guarantee immediate indexing or specific search rankings**. Indexing timing and ranking depend on Google and Bing crawl schedules and quality evaluation after production deployment.

---

## 1. Add the Production Property to Google Search Console

1. Sign in to [Google Search Console](https://search.google.com/search-console).
2. Click **Add property**.
3. Choose **URL prefix** and enter:
   `https://civiclenssd.vercel.app/`
   _(Use URL prefix unless you manage a custom apex domain with DNS TXT access; `vercel.app` subdomains verify cleanly via URL prefix.)_

---

## 2. Verify Site Ownership

1. In the **URL prefix** verification dialog, choose **HTML tag** (or **HTML file**).
2. **HTML tag method:** Copy the `content` token from Google's `<meta name="google-site-verification" content="..." />` snippet and add `verification: { google: '<token>' }` to `GLOBAL_METADATA` in [`apps/web/src/lib/seo.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/seo.ts) (or set via deployment-approved config), deploy to Vercel, and click **Verify** in Search Console.
3. Keep the verification tag active after verification succeeds.

---

## 3. Submit the Sitemap

1. In the verified Google Search Console property, open **Indexing -> Sitemaps**.
2. Under **Add a new sitemap**, enter:
   `sitemap.xml`
3. Click **Submit** and verify the status becomes **Success** with `1` discovered public URL (`https://civiclenssd.vercel.app/`).

---

## 4. Inspect Homepage Indexing

1. Open **URL Inspection** in the top search bar of Google Search Console.
2. Enter `https://civiclenssd.vercel.app/` and press **Enter**.
3. Click **Test Live URL** to verify:
   - HTTP status `200 OK`
   - User-declared canonical equals `https://civiclenssd.vercel.app/`
   - Page is allowed by `robots.txt` and has no `noindex` directive
   - Mobile-friendly rendering succeeds
   - JSON-LD structured data (`Organization`, `WebSite`, `SoftwareApplication`) parses cleanly

---

## 5. Request Indexing of the Homepage

1. After **Test Live URL** reports the page is available to Google, click **Request Indexing**.
2. Do **not** submit private routes (`/login`, `/citizen`, `/dashboard`, `/admin`, `/api/*`); these are intentionally blocked via `robots.txt` and `noindex` metadata + `X-Robots-Tag` headers.

---

## 6. Monitor Indexing & Crawl Errors

1. Regularly review **Indexing -> Pages** in Google Search Console:
   - Confirm `https://civiclenssd.vercel.app/` is **Indexed**.
   - Confirm `/login`, `/citizen/*`, `/dashboard/*`, `/admin/*`, and `/api/*` remain **Excluded** (`Blocked by robots.txt` or `Excluded by 'noindex' tag`).
2. Check **Enhancements** / **Unparsable structured data** for any JSON-LD warnings.
3. Confirm `https://civiclenssd.vercel.app/opengraph-image` returns `200` with `image/png` using a link preview checker.

---

## 7. Set Up Bing Webmaster Tools

1. Sign in to [Bing Webmaster Tools](https://www.bing.com/webmasters).
2. Choose **Import from Google Search Console** (fastest once Google Search Console is verified) or add `https://civiclenssd.vercel.app/` manually and verify via Meta Tag.
3. Under **Sitemaps**, submit `https://civiclenssd.vercel.app/sitemap.xml`.
4. Use Bing's **URL Inspection** tool on `https://civiclenssd.vercel.app/` to confirm crawlability and canonical detection.
