# Tweakit effects

Source: [tweakit.ai](https://tweakit.ai/en/). The six Vanilla packages here were
customized in the Tweakit editor and downloaded with the free Explorer credits.

| Effect | Template | Where Tallyfork uses it |
| --- | --- | --- |
| Satin Orb | <https://tweakit.ai/en/templates/satin-orb/> | Boot screen, "Building your plan…" overlay, homepage "How it works" |
| Before/After Compare | <https://tweakit.ai/en/templates/before-after-compare/> | Homepage "Compare foods" slider |
| Inward Contours | <https://tweakit.ai/en/templates/inward-contours/> | Homepage hero, "How it works", and closing call-to-action backgrounds |
| Odometer Counter | <https://tweakit.ai/en/templates/odometer-counter/> | Homepage statistics band |
| Elastic Image Trail | <https://tweakit.ai/en/templates/elastic-image-trail/> | Homepage "Recipe box" dish-photo trail |
| Wordmorrow | <https://tweakit.ai/en/templates/wordmorrow/> | Homepage hero headline |

Each `*-vanilla.zip` is the downloaded package. `packages/<name>/` holds its
unzipped files, including `YOUR-SETTINGS.md` and `WEBSITE-USE.md` (permission for
use on personal, commercial, and client websites). The runtime files that the
site imports live in `src/tweakit/<name>/` and are mounted by
`src/components/Effects.tsx`. In those copies, the image slots of
`before-after-compare` and `elastic-image-trail` point at the dish photos in
`public/recipes/` and the placeholder image files are removed; the wrapper also
passes the base-aware photo URLs at mount. The untouched packages stay under
`packages/`.
