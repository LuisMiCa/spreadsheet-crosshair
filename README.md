# Sheets Row Highlighter

Google スプレッドシートと Microsoft Excel Online で  
カレントセルの行（列）をハイライトするブラウザ拡張機能

[Chrome ウェブストア](https://chrome.google.com/webstore/detail/cejijldbedfmdehondfmoadlkhgjcmkd)

[Firefox Add-ons](https://addons.mozilla.org/ja/firefox/addon/sheets-row-highlighter/)

## Mouse-over highlighting

Enable **Mouse over** in the extension popup to mark the bottom border of the
pointed row with a one-pixel line. When **Column** is enabled, a one-pixel line
also marks the pointed column's left border. The selected row and column keep
their filled highlights independently. The existing **Row**, **Column**, color,
and opacity settings apply to both. Moving outside the grid, dragging, or using
the keyboard clears only the hover markers.
Mouse-over highlighting is off by default, can be saved per spreadsheet with
**Auto**, and is turned off by **Reset**.

Where the spreadsheet exposes cell elements, the hover highlight uses their
actual bounds. For canvas-based grids, it reads the visible row and column
separators, preferring the headers to avoid cell text and formatting. It does not
repeat the selected-cell outline's size, so extra selection-border pixels,
different row heights, and frozen separators do not cause accumulating drift.
If a canvas cannot be read or an axis has no detectable separators, hover is
omitted for that axis while the selected-cell highlight remains visible.

Highlights stay inside the visible cell area and exclude scrollbars and header
strips. Selected cells in a scrolling pane are clipped at that pane's edges, so
their row highlights do not spill over frozen rows and their column highlights
do not spill over frozen columns. Selections inside a frozen pane still work.
Excel's native-scroll mode uses sticky sibling panes; their visible boundaries
are also used to clip selections that scroll behind them.

Google Sheets updates its selection after native scrollbar events. The extension
tracks those selection changes before paint and follows the final scroll updates
briefly, then stops. Layout measurements are reused within each render, hover
reads only enabled axes, canvas sampling buffers are reused, and unchanged
overlay styles are left alone.

After updating an unpacked extension, reload the extension and the spreadsheet
tab to load the new content scripts.

To check the behavior with local spreadsheet fixtures, open
[`tests/hover.html`](tests/hover.html) in a browser. It reports passing assertions
or the first failure. These fixtures do not verify the live Google Sheets or
Excel Online interfaces.
They cover delayed selection paints during dragging, scroll settling, frozen
sticky panes, scrollbar exclusion, zoom, and independent hover borders.

## 動作イメージ

![](https://user-images.githubusercontent.com/32781959/103460310-7d533d00-4d58-11eb-8f86-55bd93330d43.jpg)

![](https://user-images.githubusercontent.com/32781959/104900953-17092400-59c0-11eb-9471-83c91f8f3192.jpg)

## ライセンス

MIT
