export const normalizeLookText = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function matchVisualizerQuery(query) {
  const mixNumbers = [];
  const text = normalizeLookText(query).replace(/\bmix\s+(\d+)\b/g, (_, number) => {
    mixNumbers.push(Number(number));
    return " ";
  });
  const words = text.trim().split(/\s+/).filter(Boolean);
  return look => mixNumbers.every(number => number === look.mixNumber) &&
    words.every(word => look.text.includes(word));
}
