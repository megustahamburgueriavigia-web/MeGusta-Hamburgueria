export async function exportSales(
  data: (string | number)[][],
  name: string,
  pdf: boolean,
) {
  if (!pdf) {
    const { default: write } = await import('write-excel-file')
    await write(
      data.map((row) =>
        row.map((v) =>
          typeof v === 'number'
            ? { type: Number, value: v }
            : { type: String, value: v },
        ),
      ),
      {
        fileName: name + '.xlsx',
        columns: [45, 40, 45, 27, 28, 20].map((width) => ({ width })),
      },
    )
    return
  }
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const supported = new Set(font.getCharacterSet())
  let page = doc.addPage([842, 595]),
    y = 550
  function header() {
    page.drawText(name + '     /     ' + doc.getPageCount(), {
      font,
      size: 11,
      x: 30,
      y: 565,
    })
  }
  header()
  for (const row of data) {
    const parts = row.map((v) =>
      typeof v === 'number'
        ? v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
        : Array.from(v)
            .map((c) => (supported.has(c.codePointAt(0)!) ? c : ' '))
            .join(''),
    )
    const line = parts.join('     |     ')
    for (const piece of line.match(/.{1,115}/g) || []) {
      if (y < 28) {
        page = doc.addPage([842, 595])
        y = 550
        header()
      }
      const size = Math.min(10, 780 / font.widthOfTextAtSize(piece, 1))
      page.drawText(piece, {
        font,
        size,
        x: 30,
        y: y - 12,
        color: rgb(0.1, 0.14, 0.19),
      })
      y -= 17
    }
  }
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name + '.pdf'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
