// v2.92 the 66 books of the Bible: [id, name, short, chapters, group, who and when, what it is about, key verse].
// Traditional authorship is given as tradition; scholars differ on several books. The code for each book is the usual one (USFM).
const B = `GEN|Genesis|Gen|50|law|Moses, by tradition|Beginnings: creation, the fall, the flood, and God's promise to Abraham, Isaac, Jacob and Joseph.|12:3
EXO|Exodus|Ex|40|law|Moses, by tradition|God rescues Israel from slavery in Egypt, gives the Ten Commandments and lives among them.|14:14
LEV|Leviticus|Lev|27|law|Moses, by tradition|How a holy God makes a way for sinful people to come near: sacrifice, purity and holy living.|19:18
NUM|Numbers|Num|36|law|Moses, by tradition|Forty years in the desert: complaints, consequences and a faithful God.|6:24
DEU|Deuteronomy|Deut|34|law|Moses, by tradition|Moses' last sermons: remember, love and obey the Lord in the new land.|6:5
JOS|Joshua|Josh|24|history|Unknown; Joshua by tradition|Israel enters the promised land under a brave new leader.|1:9
JDG|Judges|Judg|21|history|Unknown; Samuel by tradition|A sad circle of sin, trouble, crying out and rescue through Gideon, Deborah, Samson and others.|21:25
RUT|Ruth|Ruth|4|history|Unknown|A foreign widow's loyalty, a kind farmer, and the family line of David.|1:16
1SA|1 Samuel|1 Sam|31|history|Unknown|Samuel, the last judge; Saul, the first king; and the shepherd boy David.|16:7
2SA|2 Samuel|2 Sam|24|history|Unknown|David's reign: his victories, his great sin, his repentance and God's promise of an everlasting throne.|7:16
1KI|1 Kings|1 Kgs|22|history|Unknown|Solomon's wisdom and temple, the kingdom split in two, and Elijah's stand.|18:21
2KI|2 Kings|2 Kgs|25|history|Unknown|Elisha's ministry and the slow fall of Israel and Judah into exile.|17:13
1CH|1 Chronicles|1 Chr|29|history|Ezra, by tradition|David's story told again to give returning exiles hope, with worship at the centre.|16:34
2CH|2 Chronicles|2 Chr|36|history|Ezra, by tradition|The kings of Judah: when they sought the Lord they stood, when they left him they fell.|7:14
EZR|Ezra|Ezra|10|history|Ezra, by tradition|Exiles come home, rebuild the temple and return to God's word.|7:10
NEH|Nehemiah|Neh|13|history|Nehemiah and Ezra|A praying leader rebuilds Jerusalem's wall in 52 days, against opposition.|8:10
EST|Esther|Esth|10|history|Unknown|A brave queen saves her people. God is never named but is at work throughout.|4:14
JOB|Job|Job|42|wisdom|Unknown|A good man suffers, asks hard questions and meets God.|19:25
PSA|Psalms|Ps|150|wisdom|David and others|150 songs and prayers for every feeling: praise, fear, anger, guilt, thanks and trust.|23:1
PRO|Proverbs|Prov|31|wisdom|Solomon and others|Short, sharp wisdom for work, money, words, friends and family.|3:5
ECC|Ecclesiastes|Eccl|12|wisdom|The Preacher; Solomon by tradition|Life without God is chasing the wind. Fear God, and enjoy his gifts.|12:13
SNG|Song of Solomon|Song|8|wisdom|Solomon, by tradition|Poems of love between a bride and a groom.|8:7
ISA|Isaiah|Isa|66|prophets|Isaiah, about 740–680 BC|Judgment and great comfort: the Holy One of Israel and the Servant who suffers for us.|53:5
JER|Jeremiah|Jer|52|prophets|Jeremiah, about 627–586 BC|The weeping prophet warns Judah and promises a new covenant written on the heart.|31:33
LAM|Lamentations|Lam|5|prophets|Jeremiah, by tradition|Tears over fallen Jerusalem, and mercies that are new every morning.|3:22
EZK|Ezekiel|Ezek|48|prophets|Ezekiel, about 593–571 BC|Strange visions in exile: God's glory leaves, dry bones live, God's glory returns.|36:26
DAN|Daniel|Dan|12|prophets|Daniel, by tradition|Faithful young people in a foreign government, and a kingdom that will never end.|3:17
HOS|Hosea|Hos|14|prophets|Hosea, about 750 BC|A faithful husband and an unfaithful wife: God's love for a people who keep leaving.|6:6
JOL|Joel|Joel|3|prophets|Joel; date uncertain|A plague of locusts, a call to return, and the Spirit poured out on all people.|2:28
AMO|Amos|Amos|9|prophets|Amos, about 760 BC|A farmer tells the rich that worship without justice is noise.|5:24
OBA|Obadiah|Obad|1|prophets|Obadiah; date uncertain|Edom gloated when his brother fell. Pride comes down.|1:15
JON|Jonah|Jonah|4|prophets|About Jonah, 8th century BC|A prophet runs from God, and learns how wide God's mercy is.|2:9
MIC|Micah|Mic|7|prophets|Micah, about 735–700 BC|Do justly, love mercy, walk humbly; a ruler will come from Bethlehem.|6:8
NAM|Nahum|Nah|3|prophets|Nahum, 7th century BC|Cruel Nineveh will fall; the Lord is a refuge for those who trust him.|1:7
HAB|Habakkuk|Hab|3|prophets|Habakkuk, about 605 BC|Why do the wicked win? The just shall live by faith.|2:4
ZEP|Zephaniah|Zeph|3|prophets|Zephaniah, about 630 BC|The day of the Lord, and a God who sings over his people.|3:17
HAG|Haggai|Hag|2|prophets|Haggai, 520 BC|Consider your ways: put God's house first.|1:7
ZEC|Zechariah|Zech|14|prophets|Zechariah, from 520 BC|Visions of hope and a humble king riding on a donkey.|4:6
MAL|Malachi|Mal|4|prophets|Malachi, about 430 BC|A tired people argue with God, who promises a messenger to prepare the way.|3:10
MAT|Matthew|Matt|28|gospels|Matthew, by tradition|Jesus the promised King, the Sermon on the Mount and the Great Commission.|28:19
MRK|Mark|Mark|16|gospels|John Mark, by tradition from Peter|A fast-moving Gospel: Jesus the servant who came to give his life.|10:45
LUK|Luke|Luke|24|gospels|Luke, a doctor|A careful account: Jesus for the poor, for women, for outsiders and for the lost.|19:10
JHN|John|John|21|gospels|John, by tradition|Seven signs and seven “I am” sayings, written so that you may believe.|20:31
ACT|Acts|Acts|28|history2|Luke|The Holy Spirit comes and the gospel travels from Jerusalem to Rome.|1:8
ROM|Romans|Rom|16|letters|Paul, about AD 57|The gospel explained: all have sinned, God makes right by faith, and nothing can separate us from his love.|8:1
1CO|1 Corinthians|1 Cor|16|letters|Paul, about AD 55|Help for a gifted but messy church: unity, purity, love and the resurrection.|13:4
2CO|2 Corinthians|2 Cor|13|letters|Paul, about AD 56|Strength in weakness, comfort in trouble and cheerful giving.|12:9
GAL|Galatians|Gal|6|letters|Paul, about AD 49–55|Saved by faith in Christ, not by the law; free to love; the fruit of the Spirit.|2:20
EPH|Ephesians|Eph|6|letters|Paul, about AD 60|Who we are in Christ, one church, and the armour of God.|2:8
PHP|Philippians|Phil|4|letters|Paul, from prison|Joy in every situation, and the humble mind of Christ.|4:6
COL|Colossians|Col|4|letters|Paul, from prison|Christ is above everything, and he is enough.|1:17
1TH|1 Thessalonians|1 Thess|5|letters|Paul, about AD 50|Encouragement for new believers, and hope in Christ's return.|5:16
2TH|2 Thessalonians|2 Thess|3|letters|Paul, about AD 51|Stand firm, and keep working while you wait.|3:3
1TI|1 Timothy|1 Tim|6|letters|Paul|Advice to a young pastor on teaching, leaders and godliness.|4:12
2TI|2 Timothy|2 Tim|4|letters|Paul, his last letter|Guard the gospel, endure, preach the word, finish the race.|3:16
TIT|Titus|Titus|3|letters|Paul|Good leaders, sound teaching and good works in Crete.|2:11
PHM|Philemon|Phlm|1|letters|Paul|A short, tactful plea: welcome back a runaway slave as a brother.|1:16
HEB|Hebrews|Heb|13|letters|Unknown|Jesus is greater than angels, Moses, priests and sacrifices. Hold on.|12:2
JAS|James|Jas|5|letters|James, brother of the Lord, by tradition|Real faith shows itself: in trials, in the tongue, and in care for the poor.|1:22
1PE|1 Peter|1 Pet|5|letters|Peter|Hope and holy living for believers who suffer.|5:7
2PE|2 Peter|2 Pet|3|letters|Peter|Grow in grace, beware false teachers, the Lord is not slow.|3:9
1JN|1 John|1 Jn|5|letters|John|God is light and God is love: how to know you have eternal life.|1:9
2JN|2 John|2 Jn|1|letters|John|Walk in truth and love, and be careful of deceivers.|1:6
3JN|3 John|3 Jn|1|letters|John|A thank-you for hospitality, and a warning about a proud leader.|1:4
JUD|Jude|Jude|1|letters|Jude, brother of James|Contend for the faith; God is able to keep you from falling.|1:24
REV|Revelation|Rev|22|prophecy|John, on Patmos|Visions for suffering churches: the Lamb wins, and God makes all things new.|21:4`;
export const GROUPS = [["law", "The Law"], ["history", "History"], ["wisdom", "Poetry and wisdom"], ["prophets", "The Prophets"], ["gospels", "The Gospels"], ["history2", "The early Church"], ["letters", "The Letters"], ["prophecy", "Revelation"]];
export const BOOKS = B.split("\n").map((l, i) => { const [id, name, short, n, group, who, about, key] = l.split("|"); return { i, id, name, short, chapters: +n, group, who, about, key, nt: i >= 39 }; });
export const bookById = Object.fromEntries(BOOKS.map((b) => [b.id, b]));
const ALIAS = { psalm: "PSA", ps: "PSA", pss: "PSA", "song of songs": "SNG", songs: "SNG", canticles: "SNG", mt: "MAT", mk: "MRK", lk: "LUK", jn: "JHN", rm: "ROM", phillipians: "PHP", revelations: "REV", apocalypse: "REV", prov: "PRO", gn: "GEN" };
const norm = (s) => s.toLowerCase().replace(/^(first|1st|i)\s+/, "1 ").replace(/^(second|2nd|ii)\s+/, "2 ").replace(/^(third|3rd|iii)\s+/, "3 ").replace(/^([123])\s*(?=[a-z])/, "$1 ").replace(/\./g, "").replace(/\s+/g, " ").trim();
export function findBook(name) {
  const q = norm(String(name || "")); if (!q) return null;
  if (ALIAS[q]) return bookById[ALIAS[q]];
  return BOOKS.find((b) => b.id.toLowerCase() === q || norm(b.name) === q || norm(b.short) === q) || (q.replace(/\d /, "").length >= 3 ? BOOKS.find((b) => norm(b.name).startsWith(q)) : null) || null;
}
/** "John 3:16-18" → { book, c, v, to } (v null for a whole chapter), or null. */
export function parseRef(text) {
  const m = /^\s*((?:[123]|i{1,3}|first|second|third)?\s*[a-z][a-z. ]*?)\s*(\d+)(?:\s*[:.v]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/i.exec(String(text || "")); if (!m) return null;
  const book = findBook(m[1]); if (!book) return null; let c = +m[2], v = m[3] ? +m[3] : null, to = m[4] ? +m[4] : v;
  if (book.chapters === 1 && v === null && c > 1) { v = to = c; c = 1; }
  return c >= 1 && c <= book.chapters ? { book, c, v, to: v && to < v ? v : to } : null;
}
export const refText = (r) => `${r.book.id === "PSA" ? "Psalm" : r.book.name} ${r.c}${r.v ? `:${r.v}${r.to > r.v ? `-${r.to}` : ""}` : ""}`;
export const refPath = (r) => `/faith/bible/${r.book.id}/${r.c}${r.v ? `?v=${r.v}${r.to > r.v ? `-${r.to}` : ""}` : ""}`;
