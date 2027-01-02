export const EMOJIS = [
  "🐱",
  "😺",
  "😸",
  "😹",
  "😻",
  "😼",
  "😽",
  "🙀",
  "😿",
  "😾",
  "🐈",
  "🐈‍⬛",
  "🧶",
  "🐾",
];

// Picks `count` emojis, avoiding ones in `taken` until every emoji has been used.
export function pickEmojis(count, taken = []) {
  const used = [...taken];
  const picked = [];
  for (let i = 0; i < count; i++) {
    let available = EMOJIS.filter((e) => !used.includes(e));
    if (available.length === 0) {
      const counts = EMOJIS.map((e) => used.filter((u) => u === e).length);
      const min = Math.min(...counts);
      available = EMOJIS.filter((_, idx) => counts[idx] === min);
    }
    const emoji = available[Math.floor(Math.random() * available.length)];
    picked.push(emoji);
    used.push(emoji);
  }
  return picked;
}
