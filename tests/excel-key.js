// Capture the real method before the main fixture substitutes its test key.
const runExcelKeyTests = (() => {
  const getSheetKey = ExcelActiveCellLocator.prototype.getSheetKey
  return () => {
    const originalUrl = location.href
    const originalEntries = URLSearchParams.prototype.entries
    const cases = [
      [
        '?WOPISrc=https%3A%2F%2Fexample.com%2Fbook%3Fid%3D1&action=embed',
        'https://example.com/book?id=1',
      ],
      ['?action=embed&wOpIsRc=first&wopisrc=second', 'first'],
      ['?docid=one%20two&action=view', 'docid=one+two&action=view'],
      ['?wopisrc=&WOPISrc=second', 'wopisrc=&WOPISrc=second'],
      ['', ''],
    ]
    try {
      for (const blockedIterator of [false, true]) {
        // Firefox's isolated content script can see a URLSearchParams
        // iterator without access to Symbol.iterator through its Xray wrapper.
        if (blockedIterator) {
          URLSearchParams.prototype.entries = () => Object.create(null)
        }
        for (const [query, expected] of cases) {
          history.replaceState(null, '', originalUrl.split(/[?#]/)[0] + query)
          assert(getSheetKey.call(new ExcelActiveCellLocator()) === expected,
            `Excel document key works with blocked iterator=${blockedIterator}: ${query}`)
        }
      }
    } finally {
      URLSearchParams.prototype.entries = originalEntries
      history.replaceState(null, '', originalUrl)
    }
  }
})()
