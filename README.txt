سجل الصلوات — app layout
=========================

Plain static site. No build step, no npm, no server code. Drop the whole
folder at the deploy root exactly as it is.

    /                     <- deploy root (repo root for GitHub Pages)
    ├── index.html        entry point
    ├── styles.css
    ├── app.js            ES module, imports ./js/*
    ├── sw.js             service worker, scope "./"
    ├── manifest.webmanifest
    ├── robots.txt        disallow all
    ├── .nojekyll         for GitHub Pages, keep it
    ├── js/
    │   ├── dates.js
    │   ├── store.js
    │   └── stats.js
    └── icons/
        ├── icon-192.png
        ├── icon-512.png
        ├── icon-maskable-512.png
        ├── apple-touch-icon.png
        └── favicon-32.png

Notes for whoever deploys it:

- Every path is relative, so it works at a domain root or under a repo path
  such as https://<user>.github.io/<repo>/. Nothing to configure.
- Must be served over https (or localhost) or the service worker will not
  register and the app will not install to the home screen.
- Serve .webmanifest as application/manifest+json if you can; GitHub Pages
  does this correctly on its own.
- No secrets, no environment variables, no API keys, nothing to redact.
- The app holds all of the user's data in localStorage on his phone. The
  deployed files contain no personal data at all.
- Do not rename index.html or move app.js: sw.js lists the exact shell files.
- If you change any file later, bump VERSION in sw.js so installed copies
  pick the new one up.
