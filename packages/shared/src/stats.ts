export function stats(values: string[]) {
  const numbers = values
    .filter((v) => /^\d+(\.\d+)?$/.test(v))
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const n = numbers.length;
  return {
    mean: n ? numbers.reduce((a, b) => a + b, 0) / n : null,
    median: n
      ? (numbers[Math.floor((n - 1) / 2)] + numbers[Math.floor(n / 2)]) / 2
      : null,
    consensus:
      values.length >= 2 && values[0] !== "?" && new Set(values).size === 1,
  };
}
