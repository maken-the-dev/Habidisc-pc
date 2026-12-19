const STONE = { r: 168, g: 148, b: 118 };
const SOFTEN = 0.32;

function parseHex(input: string): { r: number; g: number; b: number } | null {
  const raw = input.trim().replace('#', '');
  const hex = raw.length === 3 ? raw.split('').map((char) => char + char).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  const value = parseInt(hex, 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

/** Same mix the dashboard uses so a picked color matches the disc and habit cards. */
export function softenHabitColor(input: string, fallback = '#6E9468'): string {
  const rgb = parseHex(input);
  if (!rgb) return fallback;
  const channel = (value: number, toward: number) =>
    Math.round(value + (toward - value) * SOFTEN)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(rgb.r, STONE.r)}${channel(rgb.g, STONE.g)}${channel(rgb.b, STONE.b)}`;
}
