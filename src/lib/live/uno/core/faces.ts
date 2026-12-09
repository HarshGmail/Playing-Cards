export const UNO_SIDES = ['light', 'dark'] as const;

export type UnoSide = (typeof UNO_SIDES)[number];

export const FACE_SEPARATOR = '/';

export function storedCardCode(lightCode: string, darkCode: string): string {
  return `${lightCode}${FACE_SEPARATOR}${darkCode}`;
}

export function otherSide(side: UnoSide): UnoSide {
  return side === 'light' ? 'dark' : 'light';
}

function splitFaces(storedCode: string): { light: string; dark: string | null } {
  const [light, dark] = storedCode.split(FACE_SEPARATOR);
  return { light, dark: dark ?? null };
}

export function activeFaceOf(storedCode: string, side: UnoSide): string {
  const { light, dark } = splitFaces(storedCode);
  if (dark === null || side === 'light') return light;
  return dark;
}

export function visibleFaceOf(storedCode: string, side: UnoSide): string {
  const { light, dark } = splitFaces(storedCode);
  if (dark === null) return light;
  return side === 'light' ? dark : light;
}
