# Node Flow reference fonts

These unchanged Inter WOFF2 files were retrieved on 2026-10-19 from the Google Fonts
stylesheet used by the ReferenceApp P1 reference. The stylesheet requests Inter weights
400 and 600; each weight uses the same seven subset URLs below. The accompanying
Instrument Sans declarations (weights 500 and 600) are not included here.

Source CSS query, observed in the reference page's stylesheet link:
[Google Fonts CSS](https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Instrument+Sans:wght@500;600&display=swap).

`src/components/node-flow/reference-fonts.css` preserves all source Inter
`unicode-range` declarations, uses `font-display: swap`, and exposes the CSS-only
family alias `Node Flow Inter`. This does not rename or modify the font files.
Characters outside those ranges, including ⌘ and ⇧, use the reference system-font
fallback stack.

## P2 image control font registration

The P2 reference refreshed during the same session and added Inter weight 500.
[Captured source 52](../../../../../docs/plans/assets/referenceapp-parity-2026-10-19/p2/52-current-font-source.json)
records the updated [Google Fonts CSS query](https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Instrument+Sans:wght@500;600&display=swap):
21 Inter face declarations, covering weights 400, 500 and 600 over the same seven
subset URLs and unchanged local files listed below.

`src/components/node-flow/image-controls-fonts.css` mirrors these 21 declarations
under the independent alias `Node Flow Inter Controls`, including an explicit
500 face for every subset. The original files contain the variable weight axis;
the declared face weight selects the corresponding 400, 500 or 600 axis value
instead of matching a 500 request against P1's 400/600-only registration.
Unicode ranges and `font-display: swap` remain identical to source 52.

P2 image parameter/quantity controls (including their portal content) and the
composer containing an image footer use this alias. The newly observed MCP
tooltip also uses it: source evidence 534 selects `Inter-Regular_Medium`, while
the original alias incorrectly fell back to `Inter-Regular` for that state.
This is limited to the MCP tooltip variant; the original `Node Flow Inter`
registration and other P1 workbench/node/video consumers remain unchanged.
Both aliases preserve the same system fallback for characters not covered by
the source subsets; no font binaries were replaced or downloaded.

| Local file | Original URL | Bytes |
| --- | --- | ---: |
| `inter-cyrillic-ext.woff2` | [Google Fonts file](https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa2JL7W0Q5n-wU.woff2) | 25844 |
| `inter-cyrillic.woff2` | [Google Fonts file](https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa0ZL7W0Q5n-wU.woff2) | 18744 |
| `inter-greek-ext.woff2` | [Google Fonts file](https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa2ZL7W0Q5n-wU.woff2) | 11272 |
| `inter-greek.woff2` | [Google Fonts file](https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1pL7W0Q5n-wU.woff2) | 19044 |
| `inter-vietnamese.woff2` | [Google Fonts file](https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa2pL7W0Q5n-wU.woff2) | 10280 |
| `inter-latin-ext.woff2` | [Google Fonts file](https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa25L7W0Q5n-wU.woff2) | 85272 |
| `inter-latin.woff2` | [Google Fonts file](https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7W0Q5nw.woff2) | 48432 |

Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter).
Licensed under the SIL Open Font License, Version 1.1; the complete license is
included in [OFL.txt](OFL.txt), copied from the [Google Fonts Inter license](https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt).
