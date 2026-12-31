# Frontend design

The overview is a clinical worklist with a lavender patient census and a recent-visit table. The directory moves straight to search, status filters, and sorting. The chart places the sourced summary and notes together and shows contact details alongside them when space allows.

[Ascertain’s public brand](../raw/2026-12-30-source-register.md) informed the warm neutrals, violet accents, and serif display type. Newsreader and DM Sans are bundled as open-source fonts. A dedicated Clinical Workspace identity labels the demo.

The Change Agent design skills guided the type scale, color tokens, touch targets, keyboard focus, empty and error states, and the mobile pass. Status indicators pair color with text. The worklist, directory, and chart title show names in the order `First "Preferred" Middle Last`, omitting optional parts when blank. The narrow layout reflows patient rows into two-line records. Delete actions use native modal dialogs, and chart summary citations link back to their source notes.

Dark mode uses the same violet and typography in deeper surfaces, with separate foreground tokens for controls and status badges. The theme control announces its pressed state and the selected theme persists on reload. The Filters button sits inline with search and sort on desktop and beside sort at phone width. Its expanded controls span the row. The note form keeps procedure controls optional. A procedure entry captures a name, date, and optional estimated duration. The filter label styles use explicitly sized native controls, with matched heights for selectors and date fields.

The [desktop overview](assets/overview.png), [mobile chart](assets/chart-mobile.png), and [short demo](assets/walkthrough.mp4) were captured against a fresh synthetic registry. The demo follows a chart summary to its source note.

See [requirements](requirements.md) and [verification](verification.md).
