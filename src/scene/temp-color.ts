/** Water temperature (°C) to colour, shared by the 3D and the 2D tanks. */
const STOPS: [number, [number, number, number]][] = [[18, [0.18, 0.48, 1]], [30, [0.49, 0.61, 0.78]], [38, [1, 0.69, 0.4]], [50, [1, 0.29, 0.09]]];

/** Red, green and blue, 0 to 1. */
export function tempRgb(T: number): [number, number, number] {
  if (T <= STOPS[0][0]) return STOPS[0][1];
  for (let i = 1; i < STOPS.length; i++) {
    if (T <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i], k = (T - a) / (b - a);
      return [0, 1, 2].map((j) => ca[j] + (cb[j] - ca[j]) * k) as [number, number, number];
    }
  }
  return STOPS[STOPS.length - 1][1];
}
/** A tank without a reading. */
export const NO_DATA: [number, number, number] = [0.33, 0.36, 0.4];
