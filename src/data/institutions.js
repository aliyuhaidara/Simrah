// v1.10 Nigerian tertiary institutions, for the searchable picker in sign-up and for Study Circles.
// Each line is "Name|Short name|State|Ownership" (F federal, S state, P private). Learners can ask for a missing
// one to be added; administrators approve it (institution_requests), and it then joins this list for everyone.
// Names follow the NUC, NBTE, NCCE and Health Records Board lists as they stood in 2025 (v1.45 added colleges of health
// technology, schools of health information management, private polytechnics, more colleges of education and
// monotechnics); renamed institutions keep their old name in brackets
// so either name finds them.

export const INSTITUTION_TYPES = [
  { id: "university", label: "University", note: "Federal, state, private and Open University" },
  { id: "polytechnic", label: "Polytechnic", note: "Federal, state and private polytechnics" },
  { id: "education", label: "College of Education", note: "NCE and degree programmes" },
  { id: "nursing", label: "College of Nursing / Midwifery", note: "Schools and colleges of nursing and midwifery" },
  { id: "health", label: "College of Health Technology", note: "Health technology, health information management, medical laboratory, biomedical and orthopaedic schools" }, // v1.45
  { id: "other", label: "Other college", note: "Monotechnics, agriculture, aviation, maritime, administration and others" },
];

/** What a learner can be studying for, by type of institution, with the levels for each. */
export const AWARDS = {
  university: [
    ["Bachelor's degree", ["100 Level", "200 Level", "300 Level", "400 Level", "500 Level", "600 Level"]],
    ["Pre-degree / Foundation", ["Pre-degree", "Foundation", "JUPEB / IJMB"]],
    ["Diploma / Certificate", ["Year 1", "Year 2"]],
    ["Postgraduate diploma (PGD)", ["PGD"]],
    ["Master's degree", ["Year 1", "Year 2", "Thesis stage"]],
    ["MBA / Executive MBA", ["Year 1", "Year 2", "Project stage"]],
    ["PhD / Doctorate", ["Year 1", "Year 2", "Year 3", "Year 4+", "Thesis stage"]],
  ],
  polytechnic: [
    ["ND (National Diploma)", ["Pre-ND", "ND 1", "ND 2"]],
    ["HND (Higher National Diploma)", ["HND 1", "HND 2"]],
    ["Postgraduate diploma (PGD)", ["PGD"]],
    ["Bachelor's degree (affiliated)", ["100 Level", "200 Level", "300 Level", "400 Level", "500 Level"]],
    ["Certificate", ["Certificate"]],
  ],
  education: [
    ["NCE", ["Pre-NCE", "NCE 1", "NCE 2", "NCE 3"]],
    ["Bachelor's degree (B.Ed / B.Sc.Ed)", ["100 Level", "200 Level", "300 Level", "400 Level"]],
    ["PGDE / PDE", ["PGDE / PDE"]],
  ],
  nursing: [
    ["General nursing (RN)", ["Year 1", "Year 2", "Year 3"]],
    ["Midwifery (RM)", ["Year 1", "Year 2", "Year 3"]],
    ["Post-basic nursing specialty", ["Year 1", "Year 2"]],
    ["BNSc (Nursing degree)", ["100 Level", "200 Level", "300 Level", "400 Level", "500 Level"]],
    ["Community health / midwifery", ["Year 1", "Year 2", "Year 3"]],
  ],
  // v1.45 colleges and schools of health technology and health information management
  health: [
    ["ND (National Diploma)", ["Pre-ND", "ND 1", "ND 2"]],
    ["HND (Higher National Diploma)", ["HND 1", "HND 2"]],
    ["Professional diploma (e.g. CHEW, pharmacy or lab technician)", ["Year 1", "Year 2", "Year 3"]],
    ["Certificate (e.g. JCHEW)", ["Year 1", "Year 2"]],
    ["Postgraduate diploma (PGD)", ["PGD"]],
  ],
  other: [
    ["ND (National Diploma)", ["Pre-ND", "ND 1", "ND 2"]],
    ["HND (Higher National Diploma)", ["HND 1", "HND 2"]],
    ["Diploma", ["Year 1", "Year 2", "Year 3"]],
    ["Certificate", ["Certificate"]],
  ],
};
export const awardsFor = (type) => AWARDS[type] || AWARDS.other;

const UNIVERSITIES = `
University of Lagos|UNILAG|Lagos|F
University of Ibadan|UI|Oyo|F
Obafemi Awolowo University|OAU|Osun|F
University of Nigeria, Nsukka|UNN|Enugu|F
Ahmadu Bello University, Zaria|ABU|Kaduna|F
University of Benin|UNIBEN|Edo|F
University of Ilorin|UNILORIN|Kwara|F
University of Port Harcourt|UNIPORT|Rivers|F
University of Jos|UNIJOS|Plateau|F
University of Calabar|UNICAL|Cross River|F
University of Maiduguri|UNIMAID|Borno|F
Bayero University, Kano|BUK|Kano|F
Usmanu Danfodiyo University, Sokoto|UDUS|Sokoto|F
University of Uyo|UNIUYO|Akwa Ibom|F
University of Abuja (Yakubu Gowon University)|UNIABUJA|FCT|F
Nnamdi Azikiwe University, Awka|UNIZIK|Anambra|F
Federal University of Technology, Akure|FUTA|Ondo|F
Federal University of Technology, Minna|FUTMINNA|Niger|F
Federal University of Technology, Owerri|FUTO|Imo|F
Modibbo Adama University, Yola|MAU|Adamawa|F
Abubakar Tafawa Balewa University, Bauchi|ATBU|Bauchi|F
Federal University of Agriculture, Abeokuta|FUNAAB|Ogun|F
Joseph Sarwuan Tarka University, Makurdi (Federal University of Agriculture, Makurdi)|JOSTUM|Benue|F
Michael Okpara University of Agriculture, Umudike|MOUAU|Abia|F
University of Agriculture and Environmental Sciences, Umuagwo|UAES|Imo|F
Federal University of Petroleum Resources, Effurun|FUPRE|Delta|F
Nigerian Defence Academy, Kaduna|NDA|Kaduna|F
Air Force Institute of Technology, Kaduna|AFIT|Kaduna|F
Nigerian Army University, Biu|NAUB|Borno|F
Nigerian Maritime University, Okerenkoko|NMU|Delta|F
Nigeria Police Academy, Wudil|POLAC|Kano|F
Admiralty University of Nigeria, Ibusa|ADUN|Delta|F
National Open University of Nigeria|NOUN|FCT|F
Federal University, Dutse|FUD|Jigawa|F
Federal University, Dutsin-Ma|FUDMA|Katsina|F
Federal University, Kashere|FUK|Gombe|F
Federal University of Lafia|FULAFIA|Nasarawa|F
Federal University, Lokoja|FULOKOJA|Kogi|F
Alex Ekwueme Federal University, Ndufu-Alike|AE-FUNAI|Ebonyi|F
Federal University, Otuoke|FUO|Bayelsa|F
Federal University, Oye-Ekiti|FUOYE|Ekiti|F
Federal University, Wukari|FUWUKARI|Taraba|F
Federal University, Birnin Kebbi|FUBK|Kebbi|F
Federal University, Gusau|FUGUS|Zamfara|F
Federal University, Gashua|FUGASHUA|Yobe|F
Federal University of Health Sciences, Otukpo|FUHSO|Benue|F
Federal University of Health Sciences, Azare|FUHSA|Bauchi|F
Federal University of Health Sciences, Ila-Orangun|FUHSI|Osun|F
David Umahi Federal University of Health Sciences, Uburu|DUFUHS|Ebonyi|F
Federal University of Agriculture, Zuru|FUAZ|Kebbi|F
Federal University of Technology, Babura|FUTB|Jigawa|F
Federal University of Technology, Ikot Abasi|FUTIA|Akwa Ibom|F
Federal University of Agriculture and Development Studies, Iragbiji|FUADS|Osun|F
Federal University of Transportation, Daura|FUTD|Katsina|F
Federal University of Environment and Technology, Ogoni|FUET|Rivers|F
Federal University of Applied Sciences, Kachia|FUASK|Kaduna|F
Federal University of Education, Zaria (Federal College of Education, Zaria)|FUEZ|Kaduna|F
Federal University of Education, Kano (Federal College of Education, Kano)|FUEK|Kano|F
Federal University of Education, Pankshin (Federal College of Education, Pankshin)|FUEP|Plateau|F
Alvan Ikoku Federal University of Education, Owerri|AIFUE|Imo|F
Adeyemi Federal University of Education, Ondo|AFUED|Ondo|F
Lagos State University|LASU|Lagos|S
Lagos State University of Science and Technology, Ikorodu (LASPOTECH)|LASUSTECH|Lagos|S
Lagos State University of Education, Ijanikin (AOCOED)|LASUED|Lagos|S
Olabisi Onabanjo University, Ago-Iwoye|OOU|Ogun|S
Tai Solarin University of Education, Ijagun|TASUED|Ogun|S
Moshood Abiola University of Science and Technology, Abeokuta|MAUSTECH|Ogun|S
Adekunle Ajasin University, Akungba-Akoko|AAUA|Ondo|S
Olusegun Agagu University of Science and Technology, Okitipupa|OAUSTECH|Ondo|S
University of Medical Sciences, Ondo|UNIMED|Ondo|S
Ekiti State University, Ado-Ekiti|EKSU|Ekiti|S
Bamidele Olumilua University of Education, Science and Technology, Ikere-Ekiti|BOUESTI|Ekiti|S
Osun State University|UNIOSUN|Osun|S
University of Ilesa|UNILESA|Osun|S
Ladoke Akintola University of Technology, Ogbomoso|LAUTECH|Oyo|S
Emmanuel Alayande University of Education, Oyo|EAUED|Oyo|S
First Technical University, Ibadan (Abiola Ajimobi Technical University)|AATU|Oyo|S
Kwara State University, Malete|KWASU|Kwara|S
Kwara State University of Education, Ilorin|KWASUED|Kwara|S
Ambrose Alli University, Ekpoma|AAU|Edo|S
Edo State University, Uzairue|EDSU|Edo|S
Tayo Akpata University of Education, Ekiadolor|TAUED|Edo|S
Delta State University, Abraka|DELSU|Delta|S
Dennis Osadebay University, Asaba|DOU|Delta|S
University of Delta, Agbor|UNIDEL|Delta|S
Delta State University of Science and Technology, Ozoro|DSUST|Delta|S
Rivers State University, Port Harcourt|RSU|Rivers|S
Ignatius Ajuru University of Education, Port Harcourt|IAUE|Rivers|S
Niger Delta University, Wilberforce Island|NDU|Bayelsa|S
Bayelsa Medical University, Yenagoa|BMU|Bayelsa|S
University of Africa, Toru-Orua|UAT|Bayelsa|S
Akwa Ibom State University|AKSU|Akwa Ibom|S
University of Cross River State, Calabar|UNICROSS|Cross River|S
Abia State University, Uturu|ABSU|Abia|S
Imo State University, Owerri|IMSU|Imo|S
Kingsley Ozumba Mbadiwe University, Ideato|KOMU|Imo|S
Chukwuemeka Odumegwu Ojukwu University, Uli|COOU|Anambra|S
Enugu State University of Science and Technology|ESUT|Enugu|S
Enugu State University of Medical and Applied Sciences, Igbo-Eno|ESUMAS|Enugu|S
Ebonyi State University, Abakaliki|EBSU|Ebonyi|S
Benue State University, Makurdi|BSU|Benue|S
Prince Abubakar Audu University, Anyigba (Kogi State University)|PAAU|Kogi|S
Confluence University of Science and Technology, Osara|CUSTECH|Kogi|S
Kogi State University, Kabba|KSUK|Kogi|S
Nasarawa State University, Keffi|NSUK|Nasarawa|S
Plateau State University, Bokkos|PLASU|Plateau|S
Taraba State University, Jalingo|TSU|Taraba|S
Adamawa State University, Mubi|ADSU|Adamawa|S
Gombe State University|GSU|Gombe|S
Gombe State University of Science and Technology, Kumo|GSUST|Gombe|S
Bauchi State University, Gadau|BASUG|Bauchi|S
Borno State University, Maiduguri|BOSU|Borno|S
Yobe State University, Damaturu|YSU|Yobe|S
Sule Lamido University, Kafin Hausa|SLU|Jigawa|S
Aliko Dangote University of Science and Technology, Wudil (Kano University of Science and Technology)|ADUSTECH|Kano|S
Yusuf Maitama Sule University, Kano (Northwest University)|YUMSUK|Kano|S
Sa'adatu Rimi University of Education, Kumbotso|SRUE|Kano|S
Umaru Musa Yar'Adua University, Katsina|UMYU|Katsina|S
Kaduna State University|KASU|Kaduna|S
Sokoto State University|SSU|Sokoto|S
Shehu Shagari University of Education, Sokoto|SSUE|Sokoto|S
Kebbi State University of Science and Technology, Aliero|KSUSTA|Kebbi|S
Zamfara State University, Talata Mafara|ZAMSUT|Zamfara|S
Ibrahim Badamasi Babangida University, Lapai|IBBU|Niger|S
Abdulkadir Kure University, Minna|AKU|Niger|S
Covenant University, Ota|CU|Ogun|P
Babcock University, Ilishan-Remo|BU|Ogun|P
Redeemer's University, Ede|RUN|Osun|P
Bowen University, Iwo|BOWEN|Osun|P
Afe Babalola University, Ado-Ekiti|ABUAD|Ekiti|P
Landmark University, Omu-Aran|LMU|Kwara|P
Pan-Atlantic University, Lagos|PAU|Lagos|P
American University of Nigeria, Yola|AUN|Adamawa|P
Nile University of Nigeria, Abuja|NILE|FCT|P
Baze University, Abuja|BAZE|FCT|P
Veritas University, Abuja|VUNA|FCT|P
African University of Science and Technology, Abuja|AUST|FCT|P
Miva Open University, Abuja|MIVA|FCT|P
Cosmopolitan University, Abuja|COSMO|FCT|P
Bingham University, Karu|BHU|Nasarawa|P
Mewar International University, Masaka|MIU|Nasarawa|P
Igbinedion University, Okada|IUO|Edo|P
Benson Idahosa University, Benin City|BIU|Edo|P
Wellspring University, Benin City|WU|Edo|P
Samuel Adegboyega University, Ogwa|SAU|Edo|P
Madonna University, Okija|MUO|Anambra|P
Paul University, Awka|PU|Anambra|P
Tansian University, Umunya|TU|Anambra|P
Peter University, Achina-Onneh|PUAO|Anambra|P
Godfrey Okoye University, Enugu|GOUNI|Enugu|P
Caritas University, Amorji-Nike|CARITAS|Enugu|P
Renaissance University, Ugbawka|RNU|Enugu|P
Coal City University, Enugu|CCU|Enugu|P
Maduka University, Ekwegbe|MU|Enugu|P
Evangel University, Akaeze|EUA|Ebonyi|P
Gregory University, Uturu|GUU|Abia|P
Rhema University, Aba|RU|Abia|P
Nigerian British University, Asa|NBU|Abia|P
Clifford University, Owerrinta|CLU|Abia|P
Spiritan University, Nneochi|SUN|Abia|P
Hezekiah University, Umudi|HU|Imo|P
Claretian University of Nigeria, Nekede|CUN|Imo|P
Eastern Palm University, Ogboko|EPU|Imo|P
Edwin Clark University, Kiagbodo|ECU|Delta|P
Novena University, Ogume|NU|Delta|P
Western Delta University, Oghara|WDU|Delta|P
Michael and Cecilia Ibru University, Agbarha-Otor|MCIU|Delta|P
Margaret Lawrence University, Umunede|MLU|Delta|P
PAMO University of Medical Sciences, Port Harcourt|PUMS|Rivers|P
Arthur Jarvis University, Akpabuyo|AJU|Cross River|P
Ritman University, Ikot Ekpene|RITMAN|Akwa Ibom|P
Obong University, Obong Ntak|OU|Akwa Ibom|P
Topfaith University, Mkpatak|TFU|Akwa Ibom|P
Lead City University, Ibadan|LCU|Oyo|P
Ajayi Crowther University, Oyo|ACU|Oyo|P
Atiba University, Oyo|ATIBA|Oyo|P
Dominican University, Ibadan|DUI|Oyo|P
Dominion University, Ibadan|DU|Oyo|P
Precious Cornerstone University, Ibadan|PCU|Oyo|P
Kola Daisi University, Ibadan|KDU|Oyo|P
Caleb University, Imota|CALEB|Lagos|P
Augustine University, Ilara-Epe|AUI|Lagos|P
Anchor University, Ayobo|AUL|Lagos|P
Trinity University, Yaba|TU|Lagos|P
James Hope University, Lagos|JHU|Lagos|P
Crawford University, Igbesa|CRAWFORD|Ogun|P
Crescent University, Abeokuta|CUAB|Ogun|P
Bells University of Technology, Ota|BELLS|Ogun|P
Chrisland University, Abeokuta|CHRISLAND|Ogun|P
Christopher University, Mowe|CU|Ogun|P
Mountain Top University, Ibafo|MTU|Ogun|P
McPherson University, Seriki Sotayo|MCU|Ogun|P
Hallmark University, Ijebu-Itele|HU|Ogun|P
Southwestern University, Okun-Owa|SWU|Ogun|P
Fountain University, Osogbo|FUO|Osun|P
Joseph Ayo Babalola University, Ikeji-Arakeji|JABU|Osun|P
Adeleke University, Ede|AU|Osun|P
Kings University, Odeomu|KU|Osun|P
Oduduwa University, Ipetumodu|OUI|Osun|P
Westland University, Iwo|WU|Osun|P
Achievers University, Owo|AUO|Ondo|P
Elizade University, Ilara-Mokin|EU|Ondo|P
Wesley University, Ondo|WUO|Ondo|P
Al-Hikmah University, Ilorin|AL-HIKMAH|Kwara|P
Summit University, Offa|SUO|Kwara|P
Thomas Adewumi University, Oko|TAU|Kwara|P
Ahman Pategi University, Pategi|APU|Kwara|P
University of Offa|UNIOFFA|Kwara|P
Salem University, Lokoja|SU|Kogi|P
University of Mkar, Mkar|UMM|Benue|P
Karl Kumm University, Vom|KKU|Plateau|P
Kwararafa University, Wukari|KUW|Taraba|P
Skyline University Nigeria, Kano|SUN|Kano|P
Maryam Abacha American University of Nigeria, Kano|MAAUN|Kano|P
Capital City University, Kano|CCUK|Kano|P
Al-Qalam University, Katsina|AUK|Katsina|P
Khadija University, Majia|KUM|Jigawa|P
Franco-British International University, Kaduna|FBIU|Kaduna|P
Greenfield University, Kaduna|GFU|Kaduna|P
Nok University, Kachia|NOK|Kaduna|P
Al-Ansar University, Maiduguri|AUM|Borno|P
El-Amin University, Minna|EAU|Niger|P
Newgate University, Minna|NUM|Niger|P
Edusoko University, Bida|EDUSOKO|Niger|P
African Aviation and Aerospace University, Abuja|AAAU|FCT|F
Yusuf Maitama Sule Federal University of Education, Kano|YUMSFUEK|Kano|F
Nigerian Air Force University, Bauchi|NAFU|Bauchi|F
CETEP City University, Lagos|CETEP|Lagos|P
Mudiame University, Irrua|MUI|Edo|P
Nigerian University of Technology and Management, Lagos|NUTM|Lagos|P
Peaceland University, Enugu|PU ENUGU|Enugu|P
Sam Maris University, Supare|SMU|Ondo|P
Legacy University, Okija|LUO|Anambra|P
`;

const POLYTECHNICS = `
Yaba College of Technology|YABATECH|Lagos|F
Federal Polytechnic, Ilaro|FPI|Ogun|F
Federal Polytechnic, Ado-Ekiti|FPA|Ekiti|F
Federal Polytechnic, Ede|FPE|Osun|F
Federal Polytechnic, Offa|FPO|Kwara|F
Federal Polytechnic, Ayede|FPAY|Oyo|F
Federal Polytechnic, Ile-Oluji|FEDPOLEL|Ondo|F
Kaduna Polytechnic|KADPOLY|Kaduna|F
Federal Polytechnic, Bida|FPB|Niger|F
Auchi Polytechnic (Federal Polytechnic, Auchi)|AUCHIPOLY|Edo|F
Federal Polytechnic, Nekede|FPN|Imo|F
Federal Polytechnic, Oko|OKOPOLY|Anambra|F
Akanu Ibiam Federal Polytechnic, Unwana|AIFPU|Ebonyi|F
Federal Polytechnic, Ohodo|FPOH|Enugu|F
Federal Polytechnic, Idah|FPI|Kogi|F
Federal Polytechnic, Nasarawa|FPN|Nasarawa|F
Federal Polytechnic, Wannune|FPW|Benue|F
Federal Polytechnic, N'yak, Shendam|FPNS|Plateau|F
Federal Polytechnic, Mubi|FPM|Adamawa|F
Federal Polytechnic, Bauchi|FPTB|Bauchi|F
Federal Polytechnic, Kaltungo|FPK|Gombe|F
Federal Polytechnic, Damaturu|FPD|Yobe|F
Federal Polytechnic, Monguno|FPM|Borno|F
Federal Polytechnic, Bali|FPB|Taraba|F
Federal Polytechnic, Kaura Namoda|FEDPONAM|Zamfara|F
Waziri Umaru Federal Polytechnic, Birnin Kebbi|WUFPBK|Kebbi|F
Hussaini Adamu Federal Polytechnic, Kazaure|HAFEDPOLY|Jigawa|F
Federal Polytechnic, Daura|FPD|Katsina|F
Federal Polytechnic, Ekowe|FPE|Bayelsa|F
Federal Polytechnic, Ukana|FPU|Akwa Ibom|F
Federal Polytechnic of Oil and Gas, Bonny|FPOG|Rivers|F
Federal College of Animal Health and Production Technology, Ibadan|FCAHPT|Oyo|F
Petroleum Training Institute, Effurun|PTI|Delta|F
The Polytechnic, Ibadan|POLYIBADAN|Oyo|S
Oyo State College of Agriculture and Technology, Igbo-Ora|OYSCATECH|Oyo|S
Moshood Abiola Polytechnic, Abeokuta|MAPOLY|Ogun|S
Gateway ICT Polytechnic, Saapade|GAPOSA|Ogun|S
Ogun State Institute of Technology, Igbesa|OGITECH|Ogun|S
Rufus Giwa Polytechnic, Owo|RUGIPO|Ondo|S
Osun State Polytechnic, Iree|OSPOLY|Osun|S
Osun State College of Technology, Esa-Oke|OSCOTECH|Osun|S
Ekiti State Polytechnic, Isan-Ekiti|EKSPOLY|Ekiti|S
Kwara State Polytechnic, Ilorin|KWARAPOLY|Kwara|S
Kogi State Polytechnic, Lokoja|KSP|Kogi|S
Niger State Polytechnic, Zungeru|NSPZ|Niger|S
Benue State Polytechnic, Ugbokolo|BENPOLY|Benue|S
Plateau State Polytechnic, Barkin Ladi|PLAPOLY|Plateau|S
Isa Mustapha Agwai I Polytechnic, Lafia|IMAP|Nasarawa|S
Adamawa State Polytechnic, Yola|ADAPOLY|Adamawa|S
Taraba State Polytechnic, Suntai|TSPS|Taraba|S
Abubakar Tatari Ali Polytechnic, Bauchi|ATAP|Bauchi|S
Ramat Polytechnic, Maiduguri|RAMATPOLY|Borno|S
Mai Idris Alooma Polytechnic, Geidam|MAIDPOLY|Yobe|S
Kano State Polytechnic|KANOPOLY|Kano|S
Hassan Usman Katsina Polytechnic|HUKPOLY|Katsina|S
Nuhu Bamalli Polytechnic, Zaria|NUBAPOLY|Kaduna|S
Jigawa State Polytechnic, Dutse|JIGPOLY|Jigawa|S
Umaru Ali Shinkafi Polytechnic, Sokoto|UASPOLY|Sokoto|S
Abdu Gusau Polytechnic, Talata Mafara|AGP|Zamfara|S
Delta State Polytechnic, Ogwashi-Uku|DSPG|Delta|S
Delta State Polytechnic, Otefe-Oghara|OGHARAPOLY|Delta|S
Edo State Polytechnic, Usen|EDOPOLY|Edo|S
Institute of Management and Technology, Enugu|IMT|Enugu|S
Anambra State Polytechnic, Mgbakwu|ANSPOLY|Anambra|S
Abia State Polytechnic, Aba|ABIAPOLY|Abia|S
Imo State Polytechnic, Omuma|IMOPOLY|Imo|S
Akwa Ibom State Polytechnic, Ikot Osurua|AKWAPOLY|Akwa Ibom|S
Ken Saro-Wiwa Polytechnic, Bori|KENPOLY|Rivers|S
Bayelsa State Polytechnic, Aleibiri|BYSPOLY|Bayelsa|S
Lagos City Polytechnic, Ikeja|LCP|Lagos|P
Grace Polytechnic, Surulere|GRACEPOLY|Lagos|P
Allover Central Polytechnic, Sango-Ota|ACP|Ogun|P
Interlink Polytechnic, Ijebu-Jesa|ILP|Osun|P
Igbajo Polytechnic, Igbajo|IGBAJOPOLY|Osun|P
Wolex Polytechnic, Iwo|WOLEX|Osun|P
Tower Polytechnic, Ibadan|TOWERPOLY|Oyo|P
SAF Polytechnic, Iseyin|SAFPOLY|Oyo|P
Kings Polytechnic, Ubiaja|KINGSPOLY|Edo|P
Temple Gate Polytechnic, Aba|TGP|Abia|P
Covenant Polytechnic, Aba|COVPOLY|Abia|P
Uma Ukpai Polytechnic, Asaga Ohafia|UUP|Abia|P
Dorben Polytechnic, Abuja|DORBEN|FCT|P
Federal Polytechnic, Kabo|FP|Kano|F
Federal Polytechnic, Ngodo-Isuochi|FP|Abia|F
Federal Polytechnic, Orogun|FP|Delta|F
Federal Polytechnic, Ugep|FP|Cross River|F
National Institute of Construction Technology and Management, Uromi|NICTM|Edo|F
Nigerian Army College of Environmental Science and Technology, Makurdi|NACEST|Benue|F
Abraham Adesanya Polytechnic, Ijebu-Igbo|AAP|Ogun|S
Adeseun Ogundoyin Polytechnic, Eruwa|AOP|Oyo|S
Akawe Torkula Polytechnic, Makurdi|ATP|Benue|S
Akwa Ibom State College of Arts and Science, Nung Ukim|AISCAS|Akwa Ibom|S
Binyaminu Usman Polytechnic, Hadejia|BUP|Jigawa|S
College of Agriculture, Science and Technology, Lafia|CA|Nasarawa|S
Cross River Institute of Technology and Management, Ugep|CRITM|Cross River|S
D.S. Adegbenro ICT Polytechnic, Itori-Ewekoro|DAIP|Ogun|S
Gombe State Polytechnic, Bajoga|GSP|Gombe|S
Katsina Institute of Technology and Management, Katsina|KITM|Katsina|S
Kebbi State Polytechnic, Dakingari|KSP|Kebbi|S
Captain Elechi Amadi Polytechnic, Rumuola (Port Harcourt Polytechnic)|CEAP|Rivers|S
The Oke-Ogun Polytechnic, Saki|OOP|Oyo|S
The Polytechnic, Iresi|P|Osun|S
Ajayi Polytechnic, Ikere-Ekiti|AP|Ekiti|P
Al-Hikmah Polytechnic, Karu|AHP|Nasarawa|P
American Polytechnic, Ibadan|AP|Oyo|P
Ashi Polytechnic, Anyiase|AP|Benue|P
Bellarks Polytechnic, Kwale|BP|Delta|P
Best Solution Polytechnic, Akure|BSP|Ondo|P
Bolmor Polytechnic, Ibadan|BP|Oyo|P
Brainfill Polytechnic, Ikot Ekpene|BP|Akwa Ibom|P
British Transatlantic Polytechnic|BTP|Ondo|P
Calvary Polytechnic, Owa-Oyibu|CP|Delta|P
Citi Polytechnic, Abuja|CP|FCT|P
Coastal Polytechnic, Apapa|CP|Lagos|P
Crown Polytechnic, Ado-Ekiti|CP|Ekiti|P
Daboss Polytechnic|DP|Osun|P
Distinct Polytechnic|DP|Osun|P
Eastern Polytechnic, Port Harcourt|EP|Rivers|P
Edward Olaseni Polytechnic|EOP|Ondo|P
Ekiti City Polytechnic|ECP|Ekiti|P
Eko College of Management and Technology, Lagos|ECMT|Lagos|P
El-Thomp Polytechnic, Uyo|ETP|Akwa Ibom|P
Enville Polytechnic, Lagos|EP|Lagos|P
Fidei Polytechnic, Gboko|FP|Benue|P
First City Polytechnic|FCP|Ogun|P
Foundation Polytechnic, Ikot Ekpene|FP|Akwa Ibom|P
Global Polytechnic, Benin City|GP|Edo|P
Gloryland Polytechnic|GP|Kogi|P
Gozie Anyachebelu Oragram Polytechnic|GAOP|Anambra|P
Grace Polytechnic, Lagos|GP|Lagos|P
Graceland Polytechnic, Offa|GP|Kwara|P
Grundtvig Polytechnic, Oba|GP|Anambra|P
Harry Pass Polytechnic|HPP|Benue|P
Harvard Polytechnic|HP|Kwara|P
Heritage Polytechnic, Ikot Udota|HP|Akwa Ibom|P
I-Con Universal Polytechnic, Osogbo|ICUP|Osun|P
Ibom Metropolitan Polytechnic, Uyo|IMP|Akwa Ibom|P
Iheachukwu Madubuike Institute of Technology|IMIT|Abia|P
Inspire Polytechnic|IP|Lagos|P
Intercontinental College of Technology|ICT|Benue|P
Iwo City Polytechnic, Iwo|ICP|Osun|P
Landmark Polytechnic, Ayetoro|LP|Ogun|P
Lens Polytechnic, Offa|LP|Kwara|P
Lighthouse Polytechnic, Benin City|LP|Edo|P
Loam Polytechnic|LP|Akwa Ibom|P
Marist Polytechnic, Emene|MP|Enugu|P
Mater Dei Polytechnic|MDP|Enugu|P
Montgomery Polytechnic|MP|Ekiti|P
Mustibrah Polytechnic|MP|Kano|P
NACABS Polytechnic, Akwanga|NP|Nasarawa|P
Nation Builders Polytechnic|NBP|Delta|P
Newland Polytechnic, Ilorin|NP|Kwara|P
NOGAK Polytechnic, Ikom|NP|Cross River|P
Novelty Polytechnic, Kishi|NP|Oyo|P
Odaji Agbo Polytechnic|OAP|Cross River|P
Our Saviour Institute of Science and Technology, Enugu|OSIST|Enugu|P
Paramount Polytechnic|PP|Lagos|P
Prime Polytechnic|PP|Kogi|P
Raindrops Institute of Management and Technology|RIMT|Imo|P
Ronik Polytechnic, Ikeja|RP|Lagos|P
Shaka Polytechnic, Benin City|SP|Edo|P
Stars Polytechnic|SP|Ogun|P
Sure Foundation Polytechnic, Ikot Akai|SFP|Akwa Ibom|P
The Polytechnic, Adoka|P|Benue|P
The Polytechnic, Igbo-Owu|P|Kwara|P
TimeOn Kairos Polytechnic|TKP|Lagos|P
Trinity Polytechnic, Uyo|TP|Akwa Ibom|P
Ultra Excellence Polytechnic|UEP|Akwa Ibom|P
Unique College of Management and Technology|UCMT|Lagos|P
United Polytechnic|UP|Plateau|P
Villanova Polytechnic, Imesi-Ile|VP|Osun|P
Vineyard Polytechnic|VP|Nasarawa|P
`;

const EDUCATION = `
Federal College of Education, Abeokuta|FCE ABEOKUTA|Ogun|F
Federal College of Education (Technical), Akoka|FCET AKOKA|Lagos|F
Federal College of Education (Special), Oyo|FCES OYO|Oyo|F
Federal College of Education, Iwo|FCE IWO|Osun|F
Federal College of Education, Okene|FCE OKENE|Kogi|F
Federal College of Education, Odugbo|FCE ODUGBO|Benue|F
Federal College of Education, Kontagora|FCE KONTAGORA|Niger|F
Federal College of Education, Katsina|FCE KATSINA|Katsina|F
Federal College of Education, Yola|FCE YOLA|Adamawa|F
Federal College of Education, Obudu|FCE OBUDU|Cross River|F
Federal College of Education, Eha-Amufu|FCE EHA-AMUFU|Enugu|F
Federal College of Education (Technical), Asaba|FCET ASABA|Delta|F
Federal College of Education (Technical), Omoku|FCET OMOKU|Rivers|F
Federal College of Education (Technical), Umunze|FCET UMUNZE|Anambra|F
Federal College of Education (Technical), Ekiadolor|FCET EKIADOLOR|Edo|F
Federal College of Education (Technical), Gombe|FCET GOMBE|Gombe|F
Federal College of Education (Technical), Potiskum|FCET POTISKUM|Yobe|F
Federal College of Education (Technical), Gusau|FCET GUSAU|Zamfara|F
Federal College of Education (Technical), Bichi|FCET BICHI|Kano|F
FCT College of Education, Zuba|FCTCOE|FCT|F
Michael Otedola College of Primary Education, Noforija-Epe|MOCPED|Lagos|S
Kwara State College of Education, Ilorin|KWCOED ILORIN|Kwara|S
Kwara State College of Education, Oro|KWCOED ORO|Kwara|S
Kwara State College of Education (Technical), Lafiagi|KWCOET|Kwara|S
Osun State College of Education, Ilesa|OSCOED ILESA|Osun|S
Osun State College of Education, Ila-Orangun|OSCOED ILA|Osun|S
Oyo State College of Education, Lanlate|OYSCOED|Oyo|S
Ekiti State College of Education, Ikere (now BOUESTI)|EKCOE|Ekiti|S
College of Education, Warri|COE WARRI|Delta|S
College of Education, Igueben|COE IGUEBEN|Edo|S
Kogi State College of Education, Ankpa|KSCOE ANKPA|Kogi|S
Niger State College of Education, Minna|COE MINNA|Niger|S
Jigawa State College of Education, Gumel|JSCOE|Jigawa|S
Kaduna State College of Education, Gidan Waya|KSCOE|Kaduna|S
College of Education, Gindiri|COE GINDIRI|Plateau|S
College of Education, Katsina-Ala|COE KATSINA-ALA|Benue|S
College of Education, Oju|COE OJU|Benue|S
Enugu State College of Education (Technical), Enugu|ESCET|Enugu|S
Ebonyi State College of Education, Ikwo|EBSCOE|Ebonyi|S
Nwafor Orizu College of Education, Nsugbe|NOCEN|Anambra|S
Abia State College of Education (Technical), Arochukwu|ABSCOET|Abia|S
Akwa Ibom State College of Education, Afaha Nsit|AKSCOE|Akwa Ibom|S
Cross River State College of Education, Akamkpa|CRSCOE|Cross River|S
Isaac Jasper Boro College of Education, Sagbama|IJBCOE|Bayelsa|S
Aminu Saleh College of Education, Azare|ASCOE|Bauchi|S
Umar Suleiman College of Education, Gashua|USCOE|Yobe|S
Kashim Ibrahim College of Education, Maiduguri|KICOE|Borno|S
College of Education, Jalingo|COE JALINGO|Taraba|S
Adamu Augie College of Education, Argungu|AACOE|Kebbi|S
Zamfara State College of Education, Maru|ZACOE|Zamfara|S
Isa Kaita College of Education, Dutsin-Ma|IKCOE|Katsina|S
College of Education, Akwanga|COE AKWANGA|Nasarawa|S
Federal College of Education, Ididep|FCE|Akwa Ibom|F
Nigerian Army School of Education, Ilorin|NASE|Kwara|F
Piaget College of Education, Abeokuta|PCE|Ogun|P
St. Augustine College of Education, Akoka|SACE|Lagos|P
Delar College of Education, Ibadan|DCE|Oyo|P
Yewa Central College of Education, Ayetoro|YCCE|Ogun|P
Institute of Ecumenical Education (Thinkers Corner), Enugu|IEE|Enugu|P
Ansar-Ud-Deen College of Education, Isolo|AUDCE|Lagos|P
African Thinkers Community of Inquiry College of Education, Enugu|ATCICE|Enugu|P
City College of Education, Mararaba|CCE|Nasarawa|P
Muftau Olanihun College of Education, Ibadan|MOCE|Oyo|P
Havard Wilson College of Education, Aba|HWCE|Abia|P
College of Education, Ilemona|CE|Kwara|P
Nana Aishat Memorial College of Education, Ilorin|NAMCE|Kwara|P
Ajetunmobi College of Education, Irra|ACE|Kwara|P
Adamawa State College of Education, Hong|ASCE|Adamawa|S
Adamu Tafawa Balewa College of Education, Kangere|ATBCE|Bauchi|S
Bilyaminu Othman College of Education, Dass|BOCE|Bauchi|S
College of Education and Legal Studies, Nguru|CELS|Yobe|S
College of Education, Billiri|CE|Gombe|S
College of Education, Waka-Biu|CE|Borno|S
Imo State College of Education, Ihitte-Uboma|ISCE|Imo|S
Jigawa State College of Islamic and Legal Studies, Ringim|JSCILS|Jigawa|S
Kano State College of Education and Preliminary Studies, Kano|KSCEPS|Kano|S
Mohammed Goni College of Legal and Islamic Studies, Maiduguri|MGCLIS|Borno|S
Moje College of Education, Erin-Ile|MCE|Kwara|P
Yusuf Bala Usman College of Legal and General Studies, Daura|YBUCLGS|Katsina|S
`;

const NURSING = `
School of Nursing, Lagos University Teaching Hospital|LUTH|Lagos|F
School of Midwifery, Lagos University Teaching Hospital|LUTH|Lagos|F
Lagos State College of Nursing, Igando|LASCON|Lagos|S
School of Nursing, Lagos State University Teaching Hospital, Ikeja|LASUTH|Lagos|S
School of Nursing, University College Hospital, Ibadan|UCH|Oyo|F
School of Midwifery, University College Hospital, Ibadan|UCH|Oyo|F
Oyo State College of Nursing and Midwifery, Eleyele|OYSCONM|Oyo|S
School of Nursing, Obafemi Awolowo University Teaching Hospitals, Ile-Ife|OAUTHC|Osun|F
School of Nursing, LAUTECH Teaching Hospital, Osogbo|LTH|Osun|S
School of Nursing, Federal Medical Centre, Abeokuta|FMC ABEOKUTA|Ogun|F
Ogun State College of Nursing Sciences, Abeokuta|OGSCON|Ogun|S
School of Nursing, Olabisi Onabanjo University Teaching Hospital, Sagamu|OOUTH|Ogun|S
School of Nursing, University of Medical Sciences Teaching Hospital, Akure|UNIMEDTH|Ondo|S
School of Nursing, Federal Medical Centre, Owo|FMC OWO|Ondo|F
College of Nursing Sciences, Ekiti State University Teaching Hospital, Ado-Ekiti|EKSUTH|Ekiti|S
School of Nursing, Federal Teaching Hospital, Ido-Ekiti|FETHI|Ekiti|F
School of Nursing, University of Ilorin Teaching Hospital|UITH|Kwara|F
Kwara State College of Nursing Sciences, Oke-Ode|KWACON|Kwara|S
School of Nursing, University of Benin Teaching Hospital|UBTH|Edo|F
School of Nursing, Irrua Specialist Teaching Hospital|ISTH|Edo|F
College of Nursing Sciences, Benin City|EDSCON|Edo|S
School of Nursing, Delta State University Teaching Hospital, Oghara|DELSUTH|Delta|S
Delta State School of Nursing, Agbor|DSSN|Delta|S
School of Nursing, Federal Medical Centre, Asaba|FMC ASABA|Delta|F
School of Nursing, University of Port Harcourt Teaching Hospital|UPTH|Rivers|F
Rivers State College of Nursing and Midwifery, Port Harcourt|RSCONM|Rivers|S
School of Nursing, Niger Delta University Teaching Hospital, Okolobiri|NDUTH|Bayelsa|S
Bayelsa State College of Nursing Sciences, Tombia|BYSCON|Bayelsa|S
School of Nursing, University of Uyo Teaching Hospital|UUTH|Akwa Ibom|F
Akwa Ibom State College of Nursing Sciences, Uyo|AKSCON|Akwa Ibom|S
School of Nursing, University of Calabar Teaching Hospital|UCTH|Cross River|F
Cross River State College of Nursing Sciences, Calabar|CRSCON|Cross River|S
School of Nursing, University of Nigeria Teaching Hospital, Ituku-Ozalla|UNTH|Enugu|F
School of Nursing, Enugu State University Teaching Hospital, Parklane|ESUTH|Enugu|S
School of Nursing, Nnamdi Azikiwe University Teaching Hospital, Nnewi|NAUTH|Anambra|F
Anambra State College of Nursing Sciences, Nkpor|ANSCON|Anambra|S
School of Nursing, Federal Medical Centre, Owerri|FMC OWERRI|Imo|F
Imo State College of Nursing and Midwifery, Orlu|IMSCONM|Imo|S
School of Nursing, Federal Medical Centre, Umuahia|FMC UMUAHIA|Abia|F
Abia State College of Nursing Sciences, Aba|ABSCON|Abia|S
School of Nursing, Alex Ekwueme Federal University Teaching Hospital, Abakaliki|AEFUTHA|Ebonyi|F
School of Nursing, Ahmadu Bello University Teaching Hospital, Zaria|ABUTH|Kaduna|F
Kaduna State College of Nursing and Midwifery, Kafanchan|KASCONM|Kaduna|S
School of Nursing, Aminu Kano Teaching Hospital|AKTH|Kano|F
Kano State College of Nursing and Midwifery, Kano|KASCONMI|Kano|S
School of Nursing, Jos University Teaching Hospital|JUTH|Plateau|F
Plateau State College of Nursing and Midwifery, Jos|PLSCONM|Plateau|S
School of Nursing, University of Maiduguri Teaching Hospital|UMTH|Borno|F
Borno State College of Nursing and Midwifery, Maiduguri|BOSCONM|Borno|S
School of Nursing, Abubakar Tafawa Balewa University Teaching Hospital, Bauchi|ATBUTH|Bauchi|F
Bauchi State College of Nursing and Midwifery, Bauchi|BASCONM|Bauchi|S
School of Nursing, Usmanu Danfodiyo University Teaching Hospital, Sokoto|UDUTH|Sokoto|F
Sokoto State College of Nursing Sciences, Sokoto|SOSCON|Sokoto|S
School of Nursing, Federal Medical Centre, Katsina|FMC KATSINA|Katsina|F
Katsina State College of Nursing Sciences, Katsina|KTSCON|Katsina|S
School of Nursing, Federal Medical Centre, Birnin Kudu|FMC BIRNIN KUDU|Jigawa|F
Jigawa State College of Nursing Sciences, Birnin Kudu|JISCON|Jigawa|S
School of Nursing, Federal Teaching Hospital, Gombe|FTHG|Gombe|F
Gombe State College of Nursing and Midwifery, Gombe|GOSCONM|Gombe|S
School of Nursing, Federal Medical Centre, Yola|FMC YOLA|Adamawa|F
Adamawa State College of Nursing and Midwifery, Yola|ADSCONM|Adamawa|S
Taraba State College of Nursing and Midwifery, Jalingo|TSCONM|Taraba|S
Yobe State College of Nursing and Midwifery, Damaturu|YSCONM|Yobe|S
Kebbi State College of Nursing Sciences, Birnin Kebbi|KBSCON|Kebbi|S
Zamfara State College of Nursing Sciences, Gusau|ZASCON|Zamfara|S
Niger State College of Nursing Sciences, Minna|NSCON|Niger|S
Kogi State College of Nursing and Midwifery, Obangede|KSCONM|Kogi|S
Benue State College of Nursing and Midwifery, Makurdi|BSCONM|Benue|S
Nasarawa State College of Nursing Sciences, Lafia|NASCON|Nasarawa|S
School of Nursing, University of Abuja Teaching Hospital, Gwagwalada|UATH|FCT|F
FCT School of Nursing, Gwagwalada|FCTSON|FCT|S
School of Nursing, National Hospital, Abuja|NHA|FCT|F
School of Nursing, 68 Nigerian Army Reference Hospital, Yaba|68 NARHY|Lagos|F
School of Nursing, Babcock University Teaching Hospital, Ilishan-Remo|BUTH|Ogun|P
School of Nursing, Baptist Medical Centre, Ogbomoso|BMC|Oyo|P
School of Nursing, Seventh Day Adventist Hospital, Ile-Ife|SDAH|Osun|P
School of Nursing, Iyi-Enu Mission Hospital, Ogidi|IYI-ENU|Anambra|P
School of Nursing, Evangel Hospital, Jos|EVANGEL|Plateau|P
Aliko Dangote College of Nursing Sciences, Bauchi|ADCONS|Bauchi|S
Nigerian Air Force College of Nursing Sciences, Kaduna|NAFCONS|Kaduna|F
Cross River State College of Nursing and Midwifery Sciences, Itigidi|CRSCONMS|Cross River|S
College of Nursing Sciences, Tambuwal|CONS TAMBUWAL|Sokoto|S
Ezeala College of Nursing Science, Umuseke-Okwudor|ECONS|Imo|P
School of Nursing, Wesley Guild Hospital, Ilesa|WGH ILESA|Osun|F
`;

const OTHER = `
Nigerian College of Aviation Technology, Zaria|NCAT|Kaduna|F
Federal School of Surveying, Oyo|FSS|Oyo|F
Federal College of Agriculture, Akure|FECA|Ondo|F
Federal College of Agriculture, Ibadan (Moor Plantation)|FCAI|Oyo|F
Federal College of Agriculture, Ishiagu|FCAI|Ebonyi|F
Federal College of Forestry, Ibadan|FCF IBADAN|Oyo|F
Federal College of Forestry, Jos|FCF JOS|Plateau|F
Federal College of Land Resources Technology, Owerri|FCLRT|Imo|F
Federal College of Fisheries and Marine Technology, Lagos|FCFMT|Lagos|F
Federal College of Freshwater Fisheries Technology, New Bussa|FCFFT|Niger|F
Federal College of Horticulture, Dadin Kowa|FCH|Gombe|F
Nigerian Institute of Leather and Science Technology, Zaria|NILEST|Kaduna|F
Federal School of Statistics, Ibadan|FSS IBADAN|Oyo|F
Federal Cooperative College, Ibadan|FCC IBADAN|Oyo|F
Federal Cooperative College, Kaduna|FCC KADUNA|Kaduna|F
Federal Cooperative College, Oji River|FCC OJI|Enugu|F
Nigerian Institute of Journalism, Lagos|NIJ|Lagos|P
Maritime Academy of Nigeria, Oron|MAN|Akwa Ibom|F
Federal College of Wildlife Management, New Bussa|FCWM|Niger|F
College of Agriculture, Mokwa|COA MOKWA|Niger|S
Samaru College of Agriculture, Zaria|SCA|Kaduna|S
College of Agriculture, Lafia|COA LAFIA|Nasarawa|S
College of Agriculture, Jalingo|COA JALINGO|Taraba|S
College of Agriculture, Kabba|COA KABBA|Kogi|S
College of Agriculture, Yandev|COA YANDEV|Benue|S
College of Agriculture, Garkawa|COA GARKAWA|Plateau|S
Audu Bako College of Agriculture, Dambatta|ABCOA|Kano|S
College of Agriculture, Gujba|COA GUJBA|Yobe|S
College of Agriculture, Ganye|COA GANYE|Adamawa|S
Edo State College of Agriculture, Iguoriakhi|EDOCOA|Edo|S
Delta State School of Marine Technology, Burutu|DSSMT|Delta|S
Centre for Advanced Library and Information Management, Enugu|CALIM|Enugu|F
College of Agriculture and Animal Science, Mando (DAC-ABU)|CAAS MANDO|Kaduna|F
Federal College of Agricultural Produce Technology, Kano|FCAPT|Kano|F
Federal College of Animal Health and Production Technology, Vom|FCAHPT VOM|Plateau|F
Federal College of Forestry Mechanization, Afaka|FCFM|Kaduna|F
Federal College of Forestry Resources Management, Fugar|FCFRM FUGAR|Edo|F
Federal College of Forestry Resources Management, Ishiagu|FCFRM ISHIAGU|Ebonyi|F
Federal College of Forestry Resources Management, Maiduguri|FCFRM MAIDUGURI|Borno|F
Federal College of Freshwater Fisheries Technology, Baga|FCFFT BAGA|Borno|F
Federal College of Land Resources Technology, Kuru|FCLRT KURU|Plateau|F
Federal School of Social Work, Emene|FSSW|Enugu|F
Federal School of Statistics, Manchok|FSS MANCHOK|Kaduna|F
Federal Training Centre, Calabar|FTC CALABAR|Cross River|F
Federal Training Centre, Enugu|FTC ENUGU|Enugu|F
Federal Training Centre, Ikoyi|FTC IKOYI|Lagos|F
Federal Training Centre, Ilorin|FTC ILORIN|Kwara|F
Federal Training Centre, Kaduna|FTC KADUNA|Kaduna|F
Federal Training Centre, Maiduguri|FTC MAIDUGURI|Borno|F
Institute of Administration, Ahmadu Bello University, Zaria|IOA ABU|Kaduna|F
Metallurgical Training Institute, Onitsha|MTI|Anambra|F
Michael Imoudu National Institute for Labour Studies, Ilorin|MINILS|Kwara|F
Muhammadu Buhari Meteorological Institute of Science and Technology, Katsina|MBMIST|Katsina|F
National Institute for Hospitality and Tourism, Bagauda|NIHOTOUR|Kano|F
National Institute for Legislative and Democratic Studies, Abuja|NILDS|FCT|F
National Institute for Sports, Lagos|NIS|Lagos|F
National Water Resources Institute, Mando, Kaduna|NWRI|Kaduna|F
Nigerian Army School of Finance and Administration, Apapa|NASFA|Lagos|F
Nigerian Army School of Signals, Apapa|NASS|Lagos|F
Nigerian Institute of Mining and Geosciences, Jos|NIMG|Plateau|F
Nigerian Navy College of Accounts and Finance, Owerrinta|NNCAF|Abia|F
Nigerian Navy Engineering College, Sapele|NNEC|Delta|F
School of Laundry and Dry Cleaning Technology, AKTH, Kano|SLDCT|Kano|F
School of Social Development, UPTH, Port Harcourt|SSD UPTH|Rivers|F
Mohamet Lawan College of Agriculture, Maiduguri|MOLCA|Borno|S
A.D. Rufa'i College of Legal and General Studies, Misau|ADRCLGS|Bauchi|S
Bala Abdullahi College of Administration, Funtua|BACA|Katsina|S
College of Administration, Management and Technology, Potiskum|CAMTECH|Yobe|S
College of Agriculture and Animal Health, Bakura|COAAH BAKURA|Zamfara|S
College of Agriculture, Zuru|COA ZURU|Kebbi|S
College of Arabic and Islamic Legal Studies, Ilorin|CAILS|Kwara|S
College of Business and Management Studies, Konduga|COBAMS|Borno|S
International Institute of Tourism and Hospitality, Yenagoa|IITH|Bayelsa|S
Jigawa State College of Remedial and Advanced Studies, Babura|JICORAS|Jigawa|S
Jigawa State Institute of Information Technology, Kazaure|JSIIT|Jigawa|S
Lagos State Co-operative College, Agege|LASCOCO|Lagos|S
Abuja School of Pensions and Retirement Planning|ASPRP|FCT|P
Adecom College of Business and Management Studies, Ibadan|ADECOM|Oyo|P
All Nations Institute of Marine and Technology, Oghara|ANIMT|Delta|P
Charkin Maritime Academy, Port Harcourt|CMA|Rivers|P
Global Maritime Academy, Ughelli|GMA|Delta|P
Harvarde College of Business and Management Studies, Abeokuta|HCBMS|Ogun|P
Joemarine Institute of Nautical Studies and Research, Effurun|JINSR|Delta|P
LAPO Institute for Microfinance and Management Studies, Benin City|LIMMS|Edo|P
MUSON School of Music, Lagos|MUSON|Lagos|P
Pemgo College of Business and Management Studies, Karu|PCBMS|Nasarawa|P
Savannah Institute of Technology, Abakaliki|SIT|Ebonyi|P
Usteem College of Agriculture, Osogbo|UCA|Osun|P
Wavecrest College of Catering and Hospitality Management, Lagos|WAVECREST|Lagos|P
ED-John Institute of Management and Technology, Ikorodu|EDJIMT|Lagos|P
OAK Business School, Ogun|OAK|Ogun|P
`;

// v1.45 colleges and schools of health technology, health information management, medical laboratory, biomedical
// engineering and orthopaedic technology (NBTE and Health Records Officers Registration Board lists). The ones that sat
// under "Other college" before keep their old ids, so learners who already chose them aren't affected.
const HEALTH_MOVED = new Set(["Federal College of Dental Technology and Therapy, Enugu", "Federal School of Medical Laboratory Science, Jos", "College of Health Sciences and Technology, Ijero-Ekiti", "Oyo State College of Health Science and Technology, Eleyele", "Ogun State College of Health Technology, Ilese-Ijebu", "Osun State College of Health Technology, Ilesa", "Kwara State College of Health Technology, Offa", "School of Health Technology, Ondo", "Lagos State College of Health Technology, Yaba", "College of Health Technology, Ofuoma-Ughelli", "College of Health Technology, Benin City", "Rivers State College of Health Science and Technology, Port Harcourt", "College of Health Technology, Otuogidi", "College of Health Technology, Etinan", "College of Health Technology, Calabar", "Enugu State College of Health Technology, Nkwo", "College of Health Technology, Aba", "Imo State College of Health and Management Sciences, Amaigbo", "Anambra State College of Health Technology, Obosi", "College of Health Technology, Ngwo", "Ebonyi State College of Health Sciences and Technology, Ezzamgbo", "Shehu Idris College of Health Sciences and Technology, Makarfi", "School of Health Technology, Kano", "College of Health Sciences and Technology, Kafin Hausa", "College of Health Sciences and Technology, Kankia", "College of Health Technology, Zawan", "College of Health Technology, Keffi", "College of Health Technology, Idah", "College of Health Technology, Agasha", "College of Health Sciences and Technology, Tsafe", "College of Health Sciences and Technology, Jega", "College of Health Technology, Minna", "College of Health Technology, Bauchi", "Borno College of Health Technology, Maiduguri", "College of Health Sciences and Technology, Nguru", "College of Health Technology, Kaltungo", "College of Health Technology, Mubi", "College of Health Technology, Takum", "College of Health Sciences and Technology, Tambuwal"]);
const HEALTH = `
Federal College of Dental Technology and Therapy, Enugu|FEDCODTEN|Enugu|F
Federal School of Medical Laboratory Science, Jos|FSMLS|Plateau|F
College of Health Sciences and Technology, Ijero-Ekiti|CHST IJERO|Ekiti|S
Oyo State College of Health Science and Technology, Eleyele|OYSCHST|Oyo|S
Ogun State College of Health Technology, Ilese-Ijebu|OGSCHT|Ogun|S
Osun State College of Health Technology, Ilesa|OSCHT|Osun|S
Kwara State College of Health Technology, Offa|KWCOHTO|Kwara|S
School of Health Technology, Ondo|SHT ONDO|Ondo|S
Lagos State College of Health Technology, Yaba|LACOHT|Lagos|S
College of Health Technology, Ofuoma-Ughelli|COHT UGHELLI|Delta|S
College of Health Technology, Benin City|COHT BENIN|Edo|S
Rivers State College of Health Science and Technology, Port Harcourt|RSCOHST|Rivers|S
College of Health Technology, Otuogidi|COHT OTUOGIDI|Bayelsa|S
College of Health Technology, Etinan|COHT ETINAN|Akwa Ibom|S
College of Health Technology, Calabar|COHT CALABAR|Cross River|S
Enugu State College of Health Technology, Nkwo|ESCOHT|Enugu|S
College of Health Technology, Aba|COHT ABA|Abia|S
Imo State College of Health and Management Sciences, Amaigbo|IMSCOHMAS|Imo|S
Anambra State College of Health Technology, Obosi|ANSCOHT|Anambra|S
College of Health Technology, Ngwo|COHT NGWO|Enugu|S
Ebonyi State College of Health Sciences and Technology, Ezzamgbo|EBSCOHST|Ebonyi|S
Shehu Idris College of Health Sciences and Technology, Makarfi|SICHST|Kaduna|S
School of Health Technology, Kano|SHT KANO|Kano|S
College of Health Sciences and Technology, Kafin Hausa|COHST KAFIN HAUSA|Jigawa|S
College of Health Sciences and Technology, Kankia|COHST KANKIA|Katsina|S
College of Health Technology, Zawan|COHT ZAWAN|Plateau|S
College of Health Technology, Keffi|COHT KEFFI|Nasarawa|S
College of Health Technology, Idah|COHT IDAH|Kogi|S
College of Health Technology, Agasha|COHT AGASHA|Benue|S
College of Health Sciences and Technology, Tsafe|COHST TSAFE|Zamfara|S
College of Health Sciences and Technology, Jega|COHST JEGA|Kebbi|S
College of Health Technology, Minna|COHT MINNA|Niger|S
College of Health Technology, Bauchi|COHT BAUCHI|Bauchi|S
Borno College of Health Technology, Maiduguri|BOCOHT|Borno|S
College of Health Sciences and Technology, Nguru|COHST NGURU|Yobe|S
College of Health Technology, Kaltungo|COHT KALTUNGO|Gombe|S
College of Health Technology, Mubi|COHT MUBI|Adamawa|S
College of Health Technology, Takum|COHT TAKUM|Taraba|S
College of Health Sciences and Technology, Tambuwal|COHST TAMBUWAL|Sokoto|S
ABUTH School of Health Information Management, Zaria|SHIM ABUTH|Kaduna|F
School of Health Information Management, AKTH, Kano|SHIM AKTH|Kano|F
School of Health Information Management, ATBUTH, Bauchi|SHIM ATBUTH|Bauchi|F
School of Health Information Management, NAUTH, Nnewi|SHIM NAUTH|Anambra|F
School of Health Information Management, OAUTH, Ile-Ife|SHIM OAUTH|Osun|F
School of Health Information Management, UBTH, Benin City|SHIM UBTH|Edo|F
School of Health Information Management, UCTH, Calabar|SHIM UCTH|Cross River|F
School of Health Information Management, UCH, Ibadan|SHIM UCH|Oyo|F
School of Health Information Management, UDUTH, Sokoto|SHIM UDUTH|Sokoto|F
School of Health Information Management, UITH, Ilorin|SHIM UITH|Kwara|F
School of Health Information Management, UMTH, Maiduguri|SHIM UMTH|Borno|F
School of Health Information Management, UPTH, Port Harcourt|SHIM UPTH|Rivers|F
School of Health Information Management, LUTH, Idi-Araba, Lagos|SHIM LUTH|Lagos|F
School of Health Information Management, UUTH, Uyo|SHIM UUTH|Akwa Ibom|F
Federal College of Orthopaedic Technology, Igbobi, Lagos|FECOT|Lagos|F
Institute of Health Technology, UBTH, Benin City|IHT UBTH|Edo|F
Nigerian Army School of Medical Sciences, Ojo|NASMS|Lagos|F
Nigerian Navy College of Health Sciences, Offa|NNCHS|Kwara|F
School of Biomedical Engineering Technology, ABUTH, Zaria|SBET ABUTH|Kaduna|F
School of Biomedical Engineering Technology, LUTH, Lagos|SBET LUTH|Lagos|F
School of Biomedical Engineering, UBTH, Benin City|SBE UBTH|Edo|F
School of Biomedical Engineering, UMTH, Maiduguri|SBE UMTH|Borno|F
School of Orthopaedic Cast Technology, NOH, Enugu|SOCT ENUGU|Enugu|F
School of Orthopaedic Cast Technology, NOH, Dala, Kano|SOCT KANO|Kano|F
School of Orthopaedic Cast Technology, UITH, Ilorin|SOCT UITH|Kwara|F
Bill and Melinda Gates College of Health Technology, Ningi|BMGCHT|Bauchi|S
Kano State College of Health Sciences and Technology, Kano|KSCHST|Kano|S
School of Health Technology, Akure|SHT AKURE|Ondo|S
School of Orthopaedic Cast Technology, LASUTH, Ikeja|SOCT LASUTH|Lagos|S
Adeshina College of Health Technology, Ilorin|ACHT|Kwara|P
Adonis American College of Health Technology and Sciences, Esa-Oke|AACHTS|Osun|P
Al-Maarif College of Health Sciences and Technology, Potiskum|AMCHST|Yobe|P
Aminu Dabo College of Health Sciences and Technology, Kano|ADCHST|Kano|P
Madonna College of Health Technology, Olokoro, Umuahia|MACOHTECH|Abia|P
Arolait Global College of Health Technology, Owode-Yewa|AGCHT|Ogun|P
Babalola Academy College of Health Technology, Oloru|BACHT|Kwara|P
Baptist School of Health Technology, Kafanchan|BSHT|Kaduna|P
Bartholomew College of Health Technology, Shao|BCHT|Kwara|P
Bebeji School of Health Science and Technology, Kano|BSHST|Kano|P
Bichi Academy College of Health Science and Technology, Kano|BACHST|Kano|P
Bishop Shanahan School of Medical Laboratory Technician, Nsukka|BSSMLT|Enugu|P
Centenary College of Health Science and Technology, Emohua|CCHST|Rivers|P
Crestfield College of Health Technology, Erin-Osun|CCHT|Osun|P
Central Washington College of Health Science and Technology, Enugu|CWCHST|Enugu|P
City College of Health Science and Technology, Zaria|CICHST|Kaduna|P
Uthman Bin Affan College of Health Science and Technology, Kaduna|UBACHST|Kaduna|P
College of Hygiene and Health Technology, Iseyin|COHHT|Oyo|P
Commonwealth College of Technology, Gboko|CCT GBOKO|Benue|P
Crown Point International College of Health Science and Technology|CPICHST|Niger|P
Dagamas College of Health Sciences and Technology, Zaria|DCHST|Kaduna|P
De-Potter College of Health Technology|DPCHT|Ogun|P
ECWA College of Health, Kagoro|ECWA KAGORO|Kaduna|P
Omark School of Health Technology|OSHT|Lagos|P
Edumana College of Health Science and Technology, Bida|ECHST|Niger|P
Akram's College of Health Science and Technology|AKCHST|Niger|P
Elite International College of Health Technology, Zaria|EICHT|Kaduna|P
Emirates College of Health Sciences and Technology, Kabuga|EMCHST|Kano|P
Ethan School of Health Technology, Igando|ESHT|Lagos|P
Estu Ibrahim Chata College of Health Science and Technology, Pategi|EICCHST|Kwara|P
Grand-Plus College of Health Technology|GPCHT|Kwara|P
Eucharistic Heart College of Health Technology, Orba, Nsukka|EHCHT|Enugu|P
Fabotas College of Health Science and Technology, Ado-Ekiti|FCHST|Ekiti|P
Ile Abiye College of Health Technology, Ado-Ekiti|IACHT|Ekiti|P
Famsas College of Health Technology, Keffi|FAMSAS|Nasarawa|P
GeedyStar College of Health Technology, Osogbo|GSCHT|Osun|P
Wecare College of Health Technology|WCHT|Ogun|P
Great Success College of Health Science and Technology, Gwada|GSCHST|Niger|P
Ife College of Health Science and Technology, Ile-Ife|ICHST|Osun|P
Interlink College of Health Technology, Ijebu-Jesa|ICHT|Osun|P
Lala International College of Health Science and Technology, Gusau|LICHST|Zamfara|P
Lamido School of Hygiene and Health Science, Gombe|LSHHS|Gombe|P
Lead City College of Health Technology, Ibadan|LCCHT|Oyo|P
Malikiya College of Health and Social Sciences, Bauchi|MCHSS|Bauchi|P
MAAUN College of Health Sciences and Technology, Kaduna|MAAUN CHST|Kaduna|P
Makama Dogo School of Health Technology, Nasarawa|MDSHT|Nasarawa|P
Millennium College of Health Technology, Akure|MCHT|Ondo|P
Mwaghavul College of Health Technology, Mangu|MWCHT|Plateau|P
Muslim Community College of Health Technology, Funtua|MCCHT|Katsina|P
Nazareth College of Health Science and Technology, Makurdi|NCHST|Benue|P
Newgate College of Health Technology, Minna|NGCHT|Niger|P
NKST College of Health Technology, Mkar, Gboko|NKST|Benue|P
North-South College of Health Technology, Ajase-Ipo|NSCHT|Kwara|P
Olivet College of Health Technology, Azuba|OCHT|Nasarawa|P
Ondo College of Health Sciences and Technology, Ondo|OCHST|Ondo|P
Parliament College of Health Sciences and Technology, Yelwa|PCHST|Kebbi|P
Peaceland College of Health Sciences and Technology, Enugu|PLCHST|Enugu|P
Penfield College of Health Sciences and Technology, Kaduna|PFCHST|Kaduna|P
Pilar College of Health Technology|PILCOHET|Ogun|P
South Western Nigeria College of Health Technology|SWNCHT|Ogun|P
Pogil College of Health Technology, Ijebu-Ode|PCHT|Ogun|P
Public Health Science and Technology Institute, Tunga Maje|PHSTI|FCT|P
Mother of Mercy College of Health Technology, Mgbirichi|MMCHT|Imo|P
Pyramid College of Health Technology, Kano|PYCHT|Kano|P
Rawafid International College of Health Science and Technology, Dutse|RICHST|Jigawa|P
Royal Institute of Health Technology, Ifo|RIHT|Ogun|P
Sahlan School of Health Technology, Jos|SSHT|Plateau|P
Sir Sanusi School of Health Technology, Kano|SSSHT|Kano|P
School of Health Technology, Suleja|SOHTS|Niger|P
Zuma Rock College of Health Technology|ZRCHT|Niger|P
School of Medical Laboratory Technology, Baptist Medical Centre, Saki|SMLT SAKI|Oyo|P
School of Medical Laboratory Technician, Emekuku|SMLT EMEKUKU|Imo|P
Royal College of Health Technology, Umuahia Obi-Mbieri|RCHT|Imo|P
School of Medical Laboratory, Oluyoro, Ibadan|SML OLUYORO|Oyo|P
Tropical College of Health Science and Technology, Kano|TCHST|Kano|P
Universal College of Health Technology, Imeko|UCHT|Ogun|P
Vision College of Medical Science and Health Technology, Mbaise|VCMSHT|Imo|P
Wesley Foundation School of Health Technology, Amufie, Enugu-Ezike|WFSHT|Enugu|P
Yelwa College of Health Science and Technology, Rijau|YCHST|Niger|P
Jonnyeko College of Health Science and Technology|JCHST|Ogun|P
`;

const parseList = (type, src) => src.trim().split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
  const [name, short, state, own] = l.split("|").map((x) => x.trim());
  return { type, name, short, state, own };
}).filter((i) => i.name);

export const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

/** Every built-in institution, with an id made from its type and name. */
export const INSTITUTIONS = [
  ...parseList("university", UNIVERSITIES), ...parseList("polytechnic", POLYTECHNICS), ...parseList("education", EDUCATION),
  ...parseList("nursing", NURSING), ...parseList("health", HEALTH), ...parseList("other", OTHER),
].map((i) => ({ ...i, id: `${HEALTH_MOVED.has(i.name) ? "o" : i.type[0]}-${slug(i.name.replace(/\s*\(.*?\)\s*/g, " "))}` }));
