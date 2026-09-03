# Third-party assets

| Asset                                             | Source                                                           | Rights basis                                                  | Added             |
| ------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------- | ----------------- |
| `src/assets/landing/a350-network-hero.jpg`        | User-supplied Firefly-generated AVL Network hero artwork         | First-party project media supplied by the project owner       | 2026-07-29        |
| `src/assets/landing/a350-network-story.webp`      | Existing AVL Network project asset supplied by the project owner | First-party project media                                     | Before 2026-07-28 |
| `public/media/landing/a350-cinematic-desktop.mp4` | Derived from the first-party A350 story asset                    | First-party derivative; no external footage or audio included | 2026-07-29        |
| `public/media/landing/a350-cinematic-mobile.mp4`  | Derived from the first-party A350 story asset                    | First-party derivative; no external footage or audio included | 2026-07-29        |

All newly added route, radar and ambient visuals are original CSS/SVG source in
the repository and do not require an external media licence.

The cinematic MP4 files use H.264 Baseline for broad hardware decoding support.
WebM/AV1 variants were evaluated but intentionally not added: this short,
sub-megabyte first-party sequence did not justify extra encodes, network
negotiation, and storage. The poster remains the LCP asset and the video source
is attached only when the section is visible.
