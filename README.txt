Bola Artist — the sand site, rebuilt for high-level-arts.vercel.app
====================================================================

Live: https://high-level-arts.vercel.app

This is the 12 December build with the problems that were live on it fixed,
plus the hardening it needs to be shown to real visitors. Same design, same
73 paintings, same quote form.

What was fixed
--------------
1. Gallery pager. The "previous / next gallery" links at the bottom of the
   seven gallery pages pointed at work/x.html from inside the work/ folder, so
   they resolved to work/work/x.html and 404'd. They now point at x.html.
2. og.jpg. Every page advertised assets/og.jpg as its link-preview image and
   the file did not exist. It is now there: 1200x630, cut from the hero
   photograph. The og:url and canonical URLs now name this site instead of the
   old Vercel address.
3. The black band under the hero photograph. The photograph is lifted as the
   page scrolls, but the box it sits in stopped at the hero's bottom edge, so
   the lift opened a gap that grew to about 240px on a desktop and 170px on a
   phone. The box now runs 14% past the bottom of the hero and the lift is
   capped at 12% of the hero's height, so the photograph covers the hero at
   every scroll position.
4. 404. An unknown address now gets 404.html (the page you see, styled like the
   rest of the site) with a real 404 status, instead of quietly serving the
   homepage.

What was added for visitors
---------------------------
- _headers: Content-Security-Policy, X-Content-Type-Options, Referrer-Policy,
  Permissions-Policy, Strict-Transport-Security, X-Frame-Options,
  Cross-Origin-Opener-Policy, plus a one-day cache on css/js/assets.
- robots.txt and sitemap.xml. Nothing on the site is marked noindex.
- The page's JavaScript moved out of the pages into js/boot.js and js/site.js,
  and the last inline style attribute was replaced by a class. That is what
  lets the Content-Security-Policy forbid inline script and inline style
  without breaking anything.
- quote.js: the form read the name field as form.name, which in a browser is
  the form's own name property rather than the input, so every submit threw an
  error and nothing was sent. It reads the fields through FormData now, and a
  failed send says what went wrong next to the retry.

Files
-----
index.html, about.html, work.html      the three main pages
work/*.html                            the seven gallery pages
404.html                               the not-found page
css/style.css, css/sand.css            all styling
js/boot.js, js/site.js                 the page behaviour (was inline)
quote.js                               the "Get a quote" form logic (EmailJS)
assets/hero-*.jpg, assets/hero-*.webp  the hero painting at several sizes
assets/og.jpg                          the 1200x630 link-preview image
assets/work/*.jpg                      the 73 artwork photos
assets/brush-tail.png                  the brush mark after the headline
swash.png, grain.png                   textures used by the stylesheet
_headers, robots.txt, sitemap.xml      hosting config, crawler rules

Fonts
-----
The site loads Archivo, Inter, Alex Brush and Permanent Marker from Google
Fonts, which is why _headers allows fonts.googleapis.com and
fonts.gstatic.com. A copy of Alex Brush is in fonts/ under the SIL Open Font
License if the headline font ever needs to be self-hosted.

Local preview
-------------
Plain HTML, no build step. Open index.html in a browser, or serve the folder
(python3 -m http.server) if you want the lightbox and the 404 page to behave
exactly as they do online. The _headers file only takes effect on Cloudflare
Pages.
