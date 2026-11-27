export type TextWidthMeasure = (text: string) => number;

const TOKEN_PATTERN = /[A-Za-z0-9_.,:/\\-]+|\s+|./gu;

/**
 * 贪心换行：拉丁词整词优先、超宽词按字符断行、中日韩逐字可断。
 * 预览度量与 PDF 导出必须共用这一份实现，否则同一模板的行数会不一致。
 */
export function wrapTextToLines(text: string, maxWidth: number, measure: TextWidthMeasure): string[] {
  const lines: string[] = [];

  for (const hardLine of text.split(/\r\n|\r|\n/)) {
    if (hardLine === '') {
      lines.push('');
      continue;
    }

    let current = '';
    for (const token of hardLine.match(TOKEN_PATTERN) ?? []) {
      for (const piece of splitTokenForWidth(token, maxWidth, measure)) {
        if (!current) {
          current = piece;
          continue;
        }
        if (measure(current + piece) <= maxWidth) {
          current += piece;
        } else {
          lines.push(current);
          current = piece;
        }
      }
    }
    lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

function splitTokenForWidth(token: string, maxWidth: number, measure: TextWidthMeasure): string[] {
  if (measure(token) <= maxWidth) return [token];
  const pieces: string[] = [];
  let current = '';

  for (const char of Array.from(token)) {
    if (!current || measure(current + char) <= maxWidth) {
      current += char;
    } else {
      pieces.push(current);
      current = char;
    }
  }

  if (current) pieces.push(current);
  return pieces.length > 0 ? pieces : [token];
}
