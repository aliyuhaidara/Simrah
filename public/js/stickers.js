// v2.84 Simrah stickers: her portrait with an expression, a few small touches and a word, for Messages and for
// Simrah's own chat replies. The pictures are made by tools/v2/make-stickers.mjs into /brand/stickers/<id>.webp.
// Plain data, so the server (src/messages.js, src/chatVisuals.js) reads the same list.
export const STICKERS = [
  { id: "hello", text: "Hello!", emoji: "👋", deco: ["✨", "✨"] },
  { id: "salam", text: "Assalamu alaikum", emoji: "🤲", deco: ["🌙", "✨"] },
  { id: "sannu", text: "Sannu!", emoji: "😊", deco: ["👋", "✨"] },
  { id: "morning", text: "Good morning", emoji: "☀️", deco: ["🌤️", "✨"] },
  { id: "night", text: "Good night", emoji: "🌙", deco: ["💤", "⭐"] },
  { id: "thanks", text: "Thank you", emoji: "🙏", deco: ["💙", "✨"] },
  { id: "nagode", text: "Na gode", emoji: "🙏", deco: ["💚", "✨"] },
  { id: "eseun", text: "Ẹ ṣeun", emoji: "🙏", deco: ["💛", "✨"] },
  { id: "daalu", text: "Daalụ", emoji: "🙏", deco: ["❤️", "✨"] },
  { id: "welldone", text: "Well done!", emoji: "👏", deco: ["⭐", "🌟"] },
  { id: "congrats", text: "Congrats!", emoji: "🎉", deco: ["🎊", "🥳"] },
  { id: "love", text: "Love it", emoji: "😍", deco: ["❤️", "💕"] },
  { id: "haha", text: "Haha!", emoji: "😂", deco: ["😆", "✨"] },
  { id: "wow", text: "Wow!", emoji: "😮", deco: ["❗", "✨"] },
  { id: "think", text: "Let me think…", emoji: "🤔", deco: ["❓", "💭"] },
  { id: "okay", text: "Okay!", emoji: "👍", deco: ["✅", "✨"] },
  { id: "study", text: "Study time", emoji: "📚", deco: ["✏️", "💡"] },
  { id: "fire", text: "On fire!", emoji: "🔥", deco: ["💯", "⚡"] },
  { id: "sorry", text: "Sorry", emoji: "🥺", deco: ["💙", "🌧️"] },
  { id: "done", text: "Done!", emoji: "✅", deco: ["🎯", "✨"] },
];
export const STICKER_IDS = new Set(STICKERS.map((s) => s.id));
export const stickerUrl = (id) => `/brand/stickers/${id}.webp?v=1`;
