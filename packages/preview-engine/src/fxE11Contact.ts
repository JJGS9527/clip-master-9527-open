// 同一张相纸上每个机位只出现一次。不足整行时，把格子均匀分到各行。
// 竖画幅用列排，仍按从上到下、每行从左到右的次序显影。
export function contactLayout(count: number, limit: number, tall: boolean) {
  const cells: { col: number; row: number; cols: number; rows: number }[] = []
  const lines = Math.ceil(count / Math.max(1, Math.round(limit)))
  for (let line = 0; line < lines; line++) {
    const items = Math.floor(count / lines) + (line < count % lines ? 1 : 0)
    for (let i = 0; i < items; i++) cells.push(tall
      ? { col: line, row: i, cols: lines, rows: items }
      : { col: i, row: line, cols: items, rows: lines })
  }
  if (tall) cells.sort((a, b) => a.row - b.row || a.col - b.col)
  // 偶数行列取靠下、靠右的中央格，沿用十二格版的焦点和接管方向。
  const focus = cells.findIndex(({ col, row, cols, rows }) =>
    col === Math.floor(cols / 2) && row === Math.floor(rows / 2))
  return { cells, focus }
}
