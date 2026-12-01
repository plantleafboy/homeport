/**
 * Small WCAG helpers used to keep AI-generated palettes readable.
 * Colours are hex strings (#rgb or #rrggbb); anything else is left untouched.
 */

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHex(color: string): Rgb | null {
  const value = color.trim().replace(/^#/, '');
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return null;

  const full = value.length === 3
    ? value.split('').map(char => char + char).join('')
    : value;

  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16)
  };
}

function toHex({ r, g, b }: Rgb): string {
  const hex = (channel: number) => Math.round(channel).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(color: Rgb): number {
  return (
    0.2126 * channelLuminance(color.r) +
    0.7152 * channelLuminance(color.g) +
    0.0722 * channelLuminance(color.b)
  );
}

function ratio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export function contrastRatio(foreground: string, background: string): number {
  const fg = parseHex(foreground);
  const bg = parseHex(background);
  if (!fg || !bg) return 21;
  return ratio(fg, bg);
}

function mix(from: Rgb, toward: Rgb, amount: number): Rgb {
  return {
    r: from.r + (toward.r - from.r) * amount,
    g: from.g + (toward.g - from.g) * amount,
    b: from.b + (toward.b - from.b) * amount
  };
}

/**
 * Returns `preferred` when it already reaches `minimum` contrast against
 * `background`; otherwise blends it toward black or white until it does.
 */
export function ensureContrast(preferred: string, background: string, minimum = 4.5): string {
  const fg = parseHex(preferred);
  const bg = parseHex(background);
  if (!fg || !bg) return preferred;
  if (ratio(fg, bg) >= minimum) return preferred;

  const target: Rgb = relativeLuminance(bg) > 0.5
    ? { r: 0, g: 0, b: 0 }
    : { r: 255, g: 255, b: 255 };

  for (let step = 1; step <= 10; step++) {
    const candidate = mix(fg, target, step / 10);
    if (ratio(candidate, bg) >= minimum) return toHex(candidate);
  }

  return toHex(target);
}
