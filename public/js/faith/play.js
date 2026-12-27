// v2.92 the fun side: quiz questions, who said it, verses to learn, people of the Bible, and the story in order.
const Q = (s) => s.trim().split("\n").map((l) => { const [level, q, a, w, ref] = l.split("|"); return { level: +level, q, a, w: w.split("/"), ref }; });
export const QUIZ = Q(`1|Who built the ark?|Noah|Moses/Abraham/David|Genesis 6:14
1|What did God create on the first day?|Light|The sun/Animals/Man|Genesis 1:3-5
1|Who was swallowed by a great fish?|Jonah|Peter/Daniel/Elijah|Jonah 1:17
1|Who killed Goliath?|David|Saul/Samson/Joshua|1 Samuel 17:50
1|Where was Jesus born?|Bethlehem|Nazareth/Jerusalem/Jericho|Matthew 2:1
1|How many disciples did Jesus choose as apostles?|Twelve|Ten/Seven/Seventy|Luke 6:13
1|Who betrayed Jesus?|Judas Iscariot|Peter/Thomas/Pilate|Matthew 26:14-15
1|What was Jesus' first miracle?|Water into wine|Walking on water/Feeding 5,000/Healing a blind man|John 2:11
1|Who was thrown into the lions' den?|Daniel|Joseph/Jeremiah/Stephen|Daniel 6:16
1|Who received the Ten Commandments?|Moses|Aaron/Abraham/Joshua|Exodus 31:18
1|How many days and nights did it rain in the flood?|Forty|Seven/Twelve/A hundred|Genesis 7:12
1|Who was the mother of Jesus?|Mary|Martha/Elizabeth/Hannah|Luke 1:30-31
1|What did the wise men bring?|Gold, frankincense and myrrh|Bread, oil and wine/Silver, silk and spice/Sheep, goats and doves|Matthew 2:11
1|Who baptised Jesus?|John the Baptist|Peter/Paul/Andrew|Matthew 3:13
1|Who was the first man?|Adam|Abel/Noah/Seth|Genesis 2:19-20
1|On which day did Jesus rise?|The third day|The second day/The seventh day/The fortieth day|1 Corinthians 15:4
2|Who was sold by his brothers into Egypt?|Joseph|Benjamin/Isaac/Reuben|Genesis 37:28
2|Which sea did Israel cross on dry ground?|The Red Sea|The Dead Sea/The Sea of Galilee/The Great Sea|Exodus 15:4
2|Who was the strongest judge, betrayed by Delilah?|Samson|Gideon/Ehud/Jephthah|Judges 16:18-19
2|Who asked God for wisdom instead of riches?|Solomon|David/Hezekiah/Josiah|1 Kings 3:9
2|Which prophet was taken up in a whirlwind?|Elijah|Elisha/Isaiah/Ezekiel|2 Kings 2:11
2|Who climbed a sycamore tree to see Jesus?|Zacchaeus|Nicodemus/Bartimaeus/Matthew|Luke 19:2-4
2|Who denied Jesus three times?|Peter|John/James/Thomas|Luke 22:61
2|What was Matthew's work before he followed Jesus?|Tax collector|Fisherman/Tentmaker/Shepherd|Matthew 9:9
2|Who helped carry the cross?|Simon of Cyrene|Joseph of Arimathea/Barabbas/Nicodemus|Luke 23:26
2|Where was Paul going when he met Jesus?|Damascus|Rome/Antioch/Corinth|Acts 9:3
2|What is the shortest verse in the English Bible?|Jesus wept|Rejoice evermore/Pray always/God is love|John 11:35
2|Who doubted until he saw the wounds?|Thomas|Philip/Andrew/Bartholomew|John 20:24-25
2|Which queen saved the Jews from Haman?|Esther|Vashti/Jezebel/Bathsheba|Esther 7:3-6
2|Who led Israel around Jericho?|Joshua|Caleb/Moses/Gideon|Joshua 6:2-3
2|How many loaves fed the five thousand?|Five|Two/Seven/Twelve|Matthew 14:19-21
2|Who was the first Christian martyr?|Stephen|James/Philip/Barnabas|Acts 7:59
2|What did God use to speak to Balaam?|A donkey|A dove/A burning bush/A raven|Numbers 22:28
2|Which disciple walked on water toward Jesus?|Peter|John/Andrew/Judas|Matthew 14:29
3|Who was the oldest man named in the Bible?|Methuselah|Noah/Enoch/Adam|Genesis 5:27
3|Who was the left-handed judge?|Ehud|Shamgar/Barak/Tola|Judges 3:15
3|What was Paul's trade?|Tentmaking|Carpentry/Fishing/Pottery|Acts 18:3
3|Which king saw writing on the wall?|Belshazzar|Nebuchadnezzar/Cyrus/Darius|Daniel 5:1-5
3|Who was king of Judah at eight years old and found the book of the law?|Josiah|Joash/Manasseh/Uzziah|2 Kings 22:1-8
3|Which island did John write Revelation from?|Patmos|Malta/Cyprus/Crete|Revelation 1:9
3|Who was the seller of purple who believed at Philippi?|Lydia|Priscilla/Dorcas/Phoebe|Acts 16:14
3|In which city were disciples first called Christians?|Antioch|Jerusalem/Rome/Ephesus|Acts 11:26
3|Who fell asleep during Paul's sermon and fell from a window?|Eutychus|Tychicus/Demas/Trophimus|Acts 20:9
3|How long did it take Nehemiah to finish the wall?|52 days|40 days/7 years/120 days|Nehemiah 6:15
3|Who was Ruth's second husband?|Boaz|Obed/Elimelech/Jesse|Ruth 4:13
3|Which Ethiopian official was baptised by Philip?|A eunuch of Queen Candace|A general of Pharaoh/A governor of Cyprus/A priest of Cush|Acts 8:27-38
3|What was Peter's name before Jesus changed it?|Simon|Saul/Silas/Joses|John 1:42
3|Who replaced Judas among the Twelve?|Matthias|Barnabas/Silas/Mark|Acts 1:26
3|Which prophet married an unfaithful wife as a sign?|Hosea|Amos/Joel/Micah|Hosea 1:2
3|Who interpreted Nebuchadnezzar's dream of a great image?|Daniel|Ezekiel/Mordecai/Shadrach|Daniel 2:31
3|Which church in Revelation was neither cold nor hot?|Laodicea|Smyrna/Sardis/Philadelphia|Revelation 3:14-16`);
/** [the speaker, the reference whose words are shown] */
export const SAID = [["Ruth", "Ruth 1:16"], ["Jesus", "John 14:6"], ["Joshua", "Joshua 24:15"], ["Mary, mother of Jesus", "Luke 1:38"], ["Job", "Job 19:25"], ["Paul", "Philippians 4:13"], ["Moses", "Exodus 14:13"], ["Isaiah", "Isaiah 6:8"], ["Samuel", "1 Samuel 3:10"], ["John the Baptist", "John 1:29"], ["Pilate", "John 18:38"], ["Peter", "Matthew 16:16"], ["Thomas", "John 20:28"], ["David", "1 Samuel 17:45"], ["Mordecai", "Esther 4:14"], ["Cain", "Genesis 4:9"], ["Stephen", "Acts 7:60"], ["Elijah", "1 Kings 18:21"], ["Jonah", "Jonah 2:9"], ["Nathan the prophet", "2 Samuel 12:7"], ["Joseph", "Genesis 50:20"], ["Gabriel", "Luke 1:37"]];
export const MEMORY = ["John 3:16", "Psalm 23:1", "Proverbs 3:5", "Philippians 4:13", "Romans 8:28", "Joshua 1:9", "Psalm 119:105", "Matthew 6:33", "1 John 1:9", "Jeremiah 29:11", "Romans 12:2", "Isaiah 41:10", "Ephesians 2:8", "2 Corinthians 5:17", "Galatians 5:22", "Hebrews 11:1", "Psalm 46:10", "John 14:6", "Romans 10:9", "1 Peter 5:7", "Matthew 11:28", "Psalm 37:4", "Romans 6:23", "Colossians 3:23", "Micah 6:8", "James 1:5", "Isaiah 40:31", "2 Timothy 1:7", "Psalm 51:10", "Matthew 28:19"];
/** The story of the Bible in order: [event, about when, reference]. */
export const TIMELINE = [["God creates the world", "In the beginning", "Genesis 1:1"], ["Noah and the flood", "Early days", "Genesis 7:17"], ["God calls Abraham", "About 2000 BC", "Genesis 12:1"], ["Joseph rules in Egypt", "About 1800 BC", "Genesis 41:41"], ["Moses leads the Exodus", "1400s or 1200s BC", "Exodus 14:21"], ["Joshua enters the land", "After 40 years in the desert", "Joshua 3:17"], ["The time of the judges", "About 1200–1050 BC", "Judges 2:16"], ["David becomes king", "About 1000 BC", "2 Samuel 5:3"], ["Solomon builds the temple", "About 960 BC", "1 Kings 6:1"], ["The kingdom divides", "About 930 BC", "1 Kings 12:16"], ["Israel falls to Assyria", "722 BC", "2 Kings 17:6"], ["Jerusalem falls to Babylon", "586 BC", "2 Kings 25:9"], ["The exiles come home", "538 BC", "Ezra 1:3"], ["Nehemiah rebuilds the wall", "445 BC", "Nehemiah 6:15"], ["Jesus is born", "About 5 BC", "Luke 2:7"], ["Jesus is baptised", "About AD 27", "Matthew 3:16"], ["The cross and the empty tomb", "About AD 30", "Matthew 28:6"], ["The Holy Spirit comes at Pentecost", "Fifty days later", "Acts 2:4"], ["Paul meets Jesus", "About AD 34", "Acts 9:4"], ["Paul reaches Rome", "About AD 60", "Acts 28:16"], ["John sees the new creation", "About AD 95", "Revelation 21:1"]];
/** [name, icon word, who they were, what we learn, references] */
export const PEOPLE = [
  ["Abraham", "Father of faith", "He left home at 75 with only a promise, waited 25 years for a son, and became the father of a great nation. He also made mistakes out of fear, twice.", "Faith is walking before you can see the whole map.", ["Genesis 12:1-4", "Genesis 15:6"]],
  ["Sarah", "She laughed, then believed", "Too old for a child, she laughed at God's promise. A year later she was laughing with a baby in her arms.", "Nothing is too hard for the Lord.", ["Genesis 18:12-14", "Hebrews 11:11"]],
  ["Joseph", "From pit to palace", "Betrayed by his brothers, lied about, forgotten in prison, and then made ruler of Egypt. He used his power to save the brothers who sold him.", "God can turn what was meant for evil into good.", ["Genesis 39:9", "Genesis 50:20"]],
  ["Moses", "The reluctant leader", "Raised in a palace, he fled as a killer, kept sheep for forty years, and came back to face Pharaoh, still arguing that he could not speak well.", "God doesn't need your confidence. He needs your yes.", ["Exodus 3:11-12", "Exodus 14:21"]],
  ["Deborah", "Judge and prophet", "She led Israel, settled disputes under a palm tree, and went with a frightened general into battle.", "Leadership is a gift God gives to whom he chooses.", ["Judges 4:4-9", "Judges 5:7"]],
  ["Gideon", "The least in the family", "He was hiding when the angel called him a mighty man. God cut his army from 32,000 to 300, and won.", "God sees who you will be, and starts with who you are.", ["Judges 6:12-15", "Judges 7:7"]],
  ["Ruth", "Loyal love", "A widow from Moab who refused to leave her mother-in-law. She picked leftover grain, and became the great-grandmother of King David.", "Quiet faithfulness can change history.", ["Ruth 1:16", "Ruth 4:17"]],
  ["Hannah", "The praying mother", "Mocked for having no child, she prayed so hard that the priest thought she was drunk. God gave her Samuel, and she gave him back.", "Pour out your heart. God can handle it.", ["1 Samuel 1:15", "1 Samuel 1:27-28"]],
  ["David", "A heart after God", "Shepherd, singer, soldier and king. He killed a giant and wrote songs, and he also took another man's wife. When he was confronted, he repented.", "Falling is not the end. Refusing to come back is.", ["1 Samuel 17:45", "Psalm 51:1"]],
  ["Elijah", "Fire, and a still small voice", "He called fire from heaven, then ran for his life and asked to die. God gave him food, sleep and a gentle whisper.", "Even strong people get tired. God is kind to them.", ["1 Kings 18:38", "1 Kings 19:4-12"]],
  ["Esther", "For such a time as this", "An orphan who became queen and risked her life to speak for her people.", "Your position may be for someone else's rescue.", ["Esther 4:14-16"]],
  ["Daniel", "Integrity in office", "Taken captive as a young man, he served in a foreign government for decades, with excellence, and never stopped praying.", "You can serve in a hard place without becoming like it.", ["Daniel 1:8", "Daniel 6:10"]],
  ["Nehemiah", "Prayer and planning", "A palace servant who wept, fasted, planned, asked for permission and materials, and rebuilt a city wall.", "Pray as if it depends on God, and plan as if it matters.", ["Nehemiah 1:4", "Nehemiah 4:9"]],
  ["Mary, mother of Jesus", "She said yes", "A young girl from a small town who trusted God with her name, her body and her future.", "God's biggest work often begins with a quiet yes.", ["Luke 1:38", "Luke 1:46-47"]],
  ["Peter", "The rock who cracked", "He walked on water and sank, confessed Christ and denied him, wept, was forgiven, and led the early Church.", "Jesus builds with people who have failed.", ["Matthew 16:18", "John 21:15-17"]],
  ["Mary Magdalene", "First to see him alive", "Freed from seven demons, she stayed at the cross when others ran, and was the first sent to say “he is risen”.", "Your past doesn't decide your message.", ["Luke 8:2", "John 20:16-18"]],
  ["Paul", "From enemy to apostle", "He hunted Christians until he met Jesus. Then he crossed the Roman world, planting churches and writing letters, many of them from prison.", "Nobody is too far gone.", ["Acts 9:3-6", "1 Timothy 1:15"]],
  ["Barnabas", "Son of encouragement", "He vouched for Paul when everyone was afraid of him, and gave young Mark a second chance.", "Be the person who believes in someone.", ["Acts 9:27", "Acts 11:24"]],
  ["Priscilla and Aquila", "A couple who served", "Tentmakers who opened their home to the church, and patiently taught Apollos.", "Your house and your trade can be a ministry.", ["Acts 18:2-3", "Acts 18:26"]],
  ["Timothy", "Young, and trusted", "Raised in faith by his mother and grandmother, shy and often unwell, he was given a church to lead.", "Don't let anyone despise your youth.", ["2 Timothy 1:5", "1 Timothy 4:12"]],
];
