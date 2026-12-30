// Scenario scale only. The notebook and API retain the original numeric units.
export const VND_SCALE = 1000;
type Value = number | string | undefined | null;
export const dong = (x: Value) =>
  x == null || x === "" ? "" : Math.round(Number(x) * VND_SCALE);
export const money = (x: Value) => {
  const value = dong(x);
  return value === "" ? "—" : value.toLocaleString("vi-VN") + " ₫";
};
export const original = (value: number) => value / VND_SCALE;
