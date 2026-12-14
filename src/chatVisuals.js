// v2.82 Simrah shows pictures and diagrams inside a chat reply instead of saying "I can't draw".
// Two ways, both drawn by the app (public/js/chat/visuals.js):
//   [[picture: labelled plant cell diagram]]  on its own line → openly licensed pictures from Wikimedia Commons;
//   a ```svg block                             → a diagram she draws herself (shown as a picture, never run as code).
export const VISUALS = `Pictures and diagrams: you CAN show them inside your answer, so never say you can't draw or can't show a picture.
- For a real picture or a labelled diagram of something that exists (a cell, the heart, a leaf, a circuit part, a map, a machine, a person or place), write a line on its own: [[picture: short English search words]], e.g. [[picture: labelled eukaryotic animal cell diagram]]. The app shows matching openly licensed pictures under it.
- For a diagram you design yourself (a flowchart, cycle, process, timeline, comparison, simple structure with labels, a graph sketch, a cell drawn side by side), write a \`\`\`svg block holding one complete <svg> with a viewBox (about 600 wide), white or light background, shapes with clear outlines, readable labels (font-size 14 or more, font-family sans-serif) and lines from labels to parts. No scripts, no links, no external images or fonts.
- Use at most three visuals in one answer, each right where it helps, and still explain in words. When a question asks for a diagram (e.g. "draw a well-labelled diagram"), always include one.`;
