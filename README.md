# Fixed-width text to CSV

> Part of a set of small tools for spreadsheet files: https://mr-noor-aldeen.github.io/csv-tools/

Bank exports, mainframe reports and printer dumps arrive as columns lined up with spaces and no delimiter at all. Excel's text import asks you for the break positions, and most people guess.

https://mr-noor-aldeen.github.io/fixedwidth/

## What it does

- Paste the text or open a `.txt`, `.dat` or `.prn` file.
- Works out where the columns are: a position is a boundary when every line has a blank there, and the cut goes inside that blank run rather than on its first space.
- Shows the text with a ruler, so a cut that lands in the wrong place is visible before you download.
- Lets you type the cut positions yourself, which turns detection off and uses your numbers.
- Trims the padding (on by default) or keeps it, for the cases where the spaces are the data.
- Marks the first row as a header or as data.
- Tabs count as four spaces, so a file that mixes tabs and spaces still lines up.
- A short line still produces a cell for every column, and a line longer than the last cut keeps the remainder in the final cell rather than losing it.

## What it does not do

It does not know the field definitions of your particular report. If two columns are separated by a single space and the values themselves contain single spaces, no amount of detection can tell them apart; that is what the manual cut positions are for.

## Runs offline

One page, two scripts, no dependencies, no network calls. Open `index.html` from disk and it works.

## Checks

```
node test.js
```

Twenty-three checks: detection on a real report shape, splitting a line, the header row, every row, manual cuts, widths turned into cuts, a single narrow gap, a wide gap, a minimum gap size, no gaps at all, a short line, a long line, tabs, trimming off, blank lines in the middle, empty input, CSV escaping for commas and quotes, the ruler, the ranges, and cuts given out of order.
