# personal/

Local-only overlay for Things features that are not ready (or not intended) for the official Raycast extension.

Same overlay rules as `modification/` (`package.json` merge, `CHANGELOG.md` insert, `patches/`, plain file copy). Applied after `modification/` when you pass `--personal`.

```sh
npm run personal              # build with personal/, then live reload
npm run build -- --personal   # assemble + compile once
npm run build -- --personal --latest
```

`npm run publish` never includes this folder.
