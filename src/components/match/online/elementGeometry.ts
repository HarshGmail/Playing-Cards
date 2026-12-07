export interface Point {
  x: number;
  y: number;
}

export function centerWithin(element: HTMLElement, container: HTMLElement): Point {
  const box = element.getBoundingClientRect();
  const frame = container.getBoundingClientRect();
  return { x: box.left + box.width / 2 - frame.left, y: box.top + box.height / 2 - frame.top };
}
