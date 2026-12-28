'use strict';
/* Built-in dictionary and Google Translate reply reader, from the Hebrew Typing Trainer and Hebrew Writing Trainer. */
const DICT_SOURCE = `
אבא|aba|dad
אמא|ima|mom
אח|ach|brother
אחות|achot|sister; nurse
בן|ben|son
בת|bat|daughter
סבא|saba|grandpa
סבתא|savta|grandma
דוד|dod|uncle
דודה|doda|aunt
ילד|yeled|boy, child
ילדה|yalda|girl
ילדים|yeladim|children
איש|ish|man
אישה|isha|woman; wife
אנשים|anashim|people
חבר|chaver|friend (m)
חברה|chavera|friend (f), girlfriend
שכן|shachen|neighbour (m)
שכנה|shchena|neighbour (f)
משפחה|mishpacha|family
הורים|horim|parents
תינוק|tinok|baby
נכד|neched|grandson
נכדה|nechda|granddaughter
מורה|more / mora|teacher
תלמיד|talmid|pupil, student (m)
תלמידה|talmida|pupil, student (f)
רופא|rofe|doctor (m)
רופאה|rof'a|doctor (f)
שוטר|shoter|police officer
נהג|nehag|driver
טבח|tabach|cook
מלך|melech|king
מלכה|malka|queen
נסיך|nasich|prince
חייל|chayal|soldier
זקן|zaken / zakan|old, old man; beard
בחור|bachur|young man, guy
בחורה|bachura|young woman
גבר|gever|man
אורח|orach|guest
גיבור|gibor|hero
מלאך|mal'ach|angel
כנר|kanar|violinist
ראש|rosh|head
פנים|panim|face
עין|ayin|eye
עיניים|einayim|eyes
אוזן|ozen|ear
אף|af|nose; also, even
פה|pe / po|mouth; here
שן|shen|tooth
שיניים|shinayim|teeth
לשון|lashon|tongue; language
צוואר|tsavar|neck
כתף|katef|shoulder
יד|yad|hand
ידיים|yadayim|hands
אצבע|etsba|finger
ציפורן|tsiporen|fingernail; carnation
גב|gav|back
בטן|beten|belly, stomach
לב|lev|heart
רגל|regel|leg, foot
ברך|berech|knee
עור|or|skin, leather
שיער|se'ar|hair
דם|dam|blood
עצם|etsem|bone
גוף|guf|body
זרוע|zro'a|arm
מצח|metsach|forehead
לחי|lechi|cheek
סנטר|santer|chin
שפה|safa|language; lip
בית|bayit|house, home
דירה|dira|apartment
חדר|cheder|room
מטבח|mitbach|kitchen
סלון|salon|living room
מקלחת|miklachat|shower
שירותים|sherutim|toilet; services
מרפסת|mirpeset|balcony
חלון|chalon|window
דלת|delet|door
קיר|kir|wall
רצפה|ritspa|floor
תקרה|tikra|ceiling
גג|gag|roof
מדרגות|madregot|stairs
מעלית|ma'alit|elevator, lift
שולחן|shulchan|table
כיסא|kise|chair
ספה|sapa|sofa
מיטה|mita|bed
ארון|aron|cupboard, wardrobe
מדף|madaf|shelf
מנורה|menora|lamp
שטיח|shatiach|carpet, rug
וילון|vilon|curtain
מראה|mar'a|mirror
כרית|karit|pillow
שמיכה|smicha|blanket
מגבת|magevet|towel
סבון|sabon|soap
מפתח|mafte'ach|key
שעון|sha'on|clock, watch
טלוויזיה|televizya|television
מחשב|machshev|computer
טלפון|telefon|telephone
מקרר|mekarer|fridge
תנור|tanur|oven
כיור|kiyor|sink
כוס|kos|glass, cup
צלחת|tsalachat|plate
קערה|ke'ara|bowl
סיר|sir|pot
מחבת|machvat|frying pan
מזלג|mazleg|fork
סכין|sakin|knife
כף|kaf|spoon; palm of the hand
כפית|kapit|teaspoon
בקבוק|bakbuk|bottle
סל|sal|basket
מסך|masach|screen
חצר|chatser|yard, courtyard
גדר|gader|fence
שער|sha'ar|gate; goal (sport)
לחם|lechem|bread
חלב|chalav|milk
גבינה|gvina|cheese
ביצה|beitsa|egg
חמאה|chem'a|butter
דבש|dvash|honey
סוכר|sukar|sugar
מלח|melach|salt
פלפל|pilpel|pepper
אורז|orez|rice
פסטה|pasta|pasta
מרק|marak|soup
סלט|salat|salad
בשר|basar|meat
עוף|of|chicken; bird
דג|dag|fish
תפוח|tapuach|apple
בננה|banana|banana
תפוז|tapuz|orange (fruit)
לימון|limon|lemon
ענבים|anavim|grapes
אבטיח|avatiach|watermelon
מלון|melon / malon|melon; hotel
תות|tut|strawberry
אגס|agas|pear
שזיף|shezif|plum
אפרסק|afarsek|peach
תמר|tamar|date (fruit)
זית|zayit|olive
עגבנייה|agvaniya|tomato
מלפפון|melafefon|cucumber
גזר|gezer|carrot
בצל|batsal|onion
שום|shum|garlic
חסה|chasa|lettuce
כרוב|kruv|cabbage
פטרייה|pitriya|mushroom
עוגה|uga|cake
עוגייה|ugiya|cookie
שוקולד|shokolad|chocolate
גלידה|glida|ice cream
ממתק|mamtak|sweet, candy
קפה|kafe|coffee
תה|te|tea
מיץ|mits|juice
מים|mayim|water
יין|yayin|wine
ארוחה|arucha|meal
כריך|karich|sandwich
פיתה|pita|pita bread
חומוס|chumus|hummus
פלאפל|falafel|falafel
טחינה|tchina|tahini
שקשוקה|shakshuka|shakshuka (eggs in tomato sauce)
אוכל|ochel|food
חטיף|chatif|snack
שמש|shemesh|sun
ירח|yare'ach|moon
כוכב|kochav|star
שמיים|shamayim|sky
ענן|anan|cloud
גשם|geshem|rain
שלג|sheleg|snow
רוח|ru'ach|wind; spirit
סערה|se'ara|storm
ברק|barak|lightning
רעם|ra'am|thunder
קשת|keshet|rainbow; bow
ים|yam|sea
נהר|nahar|river
אגם|agam|lake
מעיין|ma'ayan|spring (of water)
הר|har|mountain
גבעה|giv'a|hill
עמק|emek|valley
מדבר|midbar|desert
יער|ya'ar|forest
עץ|ets|tree; wood
פרח|perach|flower
עלה|ale|leaf
ענף|anaf|branch
שורש|shoresh|root
דשא|deshe|grass, lawn
אבן|even|stone
חול|chol|sand
אדמה|adama|earth, soil
סלע|sela|rock
אש|esh|fire
אוויר|avir|air
אור|or|light
חושך|choshech|darkness
צל|tsel|shade, shadow
טל|tal|dew
אי|i|island
חוף|chof|beach, shore
גל|gal|wave
נוף|nof|view, landscape
טבע|teva|nature
צמח|tsemach|plant
בוץ|buts|mud
קוץ|kots|thorn
כלב|kelev|dog
חתול|chatul|cat
סוס|sus|horse
פרה|para|cow
כבש|keves|sheep, lamb
עז|ez|goat
חמור|chamor|donkey
גמל|gamal|camel
אריה|arye|lion
נמר|namer|tiger, leopard
דוב|dov|bear
זאב|ze'ev|wolf
שועל|shu'al|fox
ארנב|arnav|rabbit
עכבר|achbar|mouse
פיל|pil|elephant
קוף|kof|monkey
ציפור|tsipor|bird
יונה|yona|dove, pigeon
תרנגול|tarnegol|rooster
ברווז|barvaz|duck
נשר|nesher|eagle
ינשוף|yanshuf|owl
כריש|karish|shark
לוויתן|livyatan|whale
צב|tsav|turtle
נחש|nachash|snake
צפרדע|tsfarde'a|frog
דבורה|dvora|bee
נמלה|nemala|ant
פרפר|parpar|butterfly
זבוב|zvuv|fly (insect)
יתוש|yatush|mosquito
עכביש|akavish|spider
חרגול|chargol|grasshopper
תולעת|tola'at|worm
צבי|tsvi|deer, gazelle
עיר|ir|city
כפר|kfar|village
רחוב|rechov|street
כביש|kvish|road
דרך|derech|way, path
גשר|gesher|bridge
כיכר|kikar|square, roundabout
שוק|shuk|market
חנות|chanut|shop
מסעדה|mis'ada|restaurant
מכולת|makolet|grocery store
בנק|bank|bank
דואר|do'ar|post, mail
מרפאה|mirpa'a|clinic
תחנה|tachana|station, stop
נמל|namal|port, harbour
שדה|sade|field
פארק|park|park
גן|gan|garden; kindergarten
גינה|gina|garden
ספרייה|sifriya|library
מוזיאון|muze'on|museum
תיאטרון|te'atron|theatre
קולנוע|kolno'a|cinema
משרד|misrad|office; ministry
מפעל|mif'al|factory
חווה|chava|farm
מגרש|migrash|sports field; plot of land
בריכה|brecha|swimming pool
ארץ|erets|country, land
עולם|olam|world
מדינה|medina|state, country
מגדל|migdal|tower
ארמון|armon|palace
טירה|tira|castle
מנהרה|minhara|tunnel
צפון|tsafon|north
דרום|darom|south
מזרח|mizrach|east
מערב|ma'arav|west
מפה|mapa|map; tablecloth
מסע|masa|journey
אוצר|otsar|treasure
מכונית|mechonit|car
אוטובוס|otobus|bus
רכבת|rakevet|train
מטוס|matos|airplane
אונייה|oniya|ship
ספינה|sfina|ship, boat
סירה|sira|small boat
אופניים|ofanayim|bicycle
אופנוע|ofano'a|motorcycle
משאית|masa'it|truck
מונית|monit|taxi
טייס|tayas|pilot
ספר|sefer|book
מחברת|machberet|notebook
עט|et|pen
עיפרון|iparon|pencil
מחק|machak|eraser
לוח|lu'ach|board; calendar
כיתה|kita|class, classroom
שיעור|shi'ur|lesson
מבחן|mivchan|test, exam
ציון|tsiyun|grade, mark
שאלה|she'ela|question
תשובה|tshuva|answer
מילה|mila|word
משפט|mishpat|sentence; trial
אות|ot|letter (of the alphabet); sign
מספר|mispar|number
דף|daf|page, sheet
מכתב|michtav|letter (mail)
עיתון|iton|newspaper
סיפור|sipur|story
שיר|shir|song, poem
אגדה|agada|legend, fairy tale
עבודה|avoda|work, job
משכורת|maskoret|salary
כסף|kesef|money; silver
מחיר|mechir|price
חינוך|chinuch|education
יום|yom|day
לילה|layla|night
שבוע|shavu'a|week
חודש|chodesh|month
שנה|shana|year
שעה|sha'a|hour
דקה|daka|minute
שנייה|shniya|second (time)
רגע|rega|moment
היום|hayom|today
מחר|machar|tomorrow
אתמול|etmol|yesterday
עכשיו|achshav|now
תמיד|tamid|always
קיץ|kayits|summer
חורף|choref|winter
אביב|aviv|spring (season)
סתיו|stav|autumn
בוקר|boker|morning
צהריים|tsohorayim|noon, midday
ערב|erev|evening
חג|chag|holiday, festival
שבת|shabat|Sabbath, Saturday
זמן|zman|time
עונה|ona|season
אהבה|ahava|love
שמחה|simcha|joy, happiness
עצב|etsev|sadness
פחד|pachad|fear
כעס|ka'as|anger
תקווה|tikva|hope
חלום|chalom|dream
רעיון|ra'ayon|idea
מקום|makom|place
דבר|davar|thing
חיים|chayim|life
שלום|shalom|hello; peace
אמת|emet|truth
כוח|ko'ach|strength, power
חופש|chofesh|freedom; vacation
חוק|chok|law
מזל|mazal|luck
טעם|ta'am|taste
ריח|re'ach|smell
קול|kol|voice, sound
צבע|tseva|colour; paint
צורה|tsura|shape, form
גודל|godel|size
משקל|mishkal|weight
מחשבה|machshava|thought
זיכרון|zikaron|memory
סוד|sod|secret
מתנה|matana|gift, present
הפתעה|hafta'a|surprise
מסיבה|mesiba|party
חגיגה|chagiga|celebration
משחק|mischak|game
ספורט|sport|sport
כדור|kadur|ball
ריצה|ritsa|running, a run
שחייה|schiya|swimming
מוזיקה|muzika|music
ריקוד|rikud|dance
ציור|tsiyur|painting, drawing
תמונה|tmuna|picture, photo
סרט|seret|film, movie
חיוך|chiyuch|smile
צחוק|tschok|laughter
ערך|erech|value
טעות|ta'ut|mistake
טיול|tiyul|trip, hike
מצב|matsav|situation, condition
מרוץ|merots|race
לחץ|lachats|pressure, stress
חוץ|chuts|outside
תוף|tof|drum
שף|shef|chef
אוסף|osef|collection
סוף|sof|end
זהב|zahav|gold
זוג|zug|pair, couple
תזמורת|tizmoret|orchestra
טבעת|taba'at|ring
מטרייה|mitriya|umbrella
שטח|shetach|area, terrain
פטיש|patish|hammer
מחט|machat|needle
מצלמה|matslema|camera
לבן|lavan|white
שחור|shachor|black
אדום|adom|red
כחול|kachol|blue
ירוק|yarok|green
צהוב|tsahov|yellow
כתום|katom|orange (colour)
סגול|sagol|purple
ורוד|varod|pink
חום|chum|brown
אפור|afor|grey
גדול|gadol|big
קטן|katan|small
ארוך|aroch|long
קצר|katsar|short
גבוה|gavoha|tall, high
נמוך|namuch|low, short
חדש|chadash|new
ישן|yashan|old (not new)
יפה|yafe|beautiful
טוב|tov|good
חם|cham|hot, warm
קר|kar|cold
קל|kal|easy; light
כבד|kaved|heavy
מהיר|mahir|fast
איטי|iti|slow
חזק|chazak|strong
חלש|chalash|weak
עשיר|ashir|rich
שמח|sameach|happy
עצוב|atsuv|sad
עייף|ayef|tired
רעב|ra'ev|hungry
צמא|tsame|thirsty
חכם|chacham|wise, clever
נחמד|nechmad|nice
מתוק|matok|sweet
מר|mar|bitter; Mr.
חמוץ|chamuts|sour
מלוח|maluach|salty
רטוב|ratov|wet
יבש|yavesh|dry
נקי|naki|clean
ריק|rek|empty
מלא|male|full
פתוח|patuach|open
סגור|sagur|closed
קשה|kashe|hard, difficult
רך|rach|soft
עגול|agol|round
ישר|yashar|straight; honest
עמוק|amok|deep
רחב|rachav|wide
צר|tsar|narrow
שקט|shaket|quiet
רועש|ro'esh|noisy
בהיר|bahir|bright, light
ראשון|rishon|first
אחרון|acharon|last
שני|sheni|second; Monday
שלישי|shlishi|third; Tuesday
טרי|tari|fresh
נמרץ|nimrats|energetic
זול|zol|cheap
יקר|yakar|expensive; dear
לאכול|le'echol|to eat
לשתות|lishtot|to drink
לישון|lishon|to sleep
לקום|lakum|to get up
ללכת|lalechet|to go, to walk
לבוא|lavo|to come
לרוץ|laruts|to run
לשבת|lashevet|to sit
לעמוד|la'amod|to stand
לכתוב|lichtov|to write
לקרוא|likro|to read; to call
לדבר|ledaber|to speak
לשמוע|lishmo'a|to hear
לראות|lir'ot|to see
לחשוב|lachshov|to think
לדעת|lada'at|to know
לאהוב|le'ehov|to love
לעבוד|la'avod|to work
ללמוד|lilmod|to learn, to study
ללמד|lelamed|to teach
לשחק|lesachek|to play
לשיר|lashir|to sing
לרקוד|lirkod|to dance
לבשל|levashel|to cook
לנקות|lenakot|to clean
לקנות|liknot|to buy
למכור|limkor|to sell
לפתוח|liftoach|to open
לסגור|lisgor|to close
לתת|latet|to give
לקחת|lakachat|to take
לשאול|lish'ol|to ask
לענות|la'anot|to answer
לעזור|la'azor|to help
לחכות|lechakot|to wait
לנסוע|linso'a|to travel, to drive
לטוס|latus|to fly
לשחות|lischot|to swim
לצחוק|litschok|to laugh
לבכות|livkot|to cry
לצייר|letsayer|to draw, to paint
לבנות|livnot|to build
לשלם|leshalem|to pay
לספור|lispor|to count
לזכור|lizkor|to remember
לשכוח|lishkoach|to forget
לחפש|lechapes|to look for
למצוא|limtso|to find
לנסות|lenasot|to try
להבין|lehavin|to understand
לעשות|la'asot|to do, to make
להגיע|lehagi'a|to arrive
לצאת|latset|to go out
להיכנס|lehikanes|to enter
לחזור|lachzor|to return
לגור|lagur|to live (somewhere)
להתחיל|lehatchil|to start
לגמור|ligmor|to finish
לשלוח|lishloach|to send
לקבל|lekabel|to receive, to get
לבחור|livchor|to choose
לשמור|lishmor|to keep, to guard
לזרוק|lizrok|to throw
לתפוס|litpos|to catch
לקפוץ|likpots|to jump
לטפס|letapes|to climb
לנוח|lanuach|to rest
לחייך|lechayech|to smile
לחבק|lechabek|to hug
לרחוץ|lirchots|to wash
ללבוש|lilbosh|to wear, to put on
אכל|achal|he ate
שתה|shata|he drank
קם|kam|he got up
הלך|halach|he went, he walked
בא|ba|he came; comes
רץ|rats|he ran; runs
ישב|yashav|he sat
עמד|amad|he stood
כתב|katav|he wrote
קרא|kara|he read; he called
דיבר|diber|he spoke
שמע|shama|he heard
ראה|ra'a|he saw
חשב|chashav|he thought
ידע|yada|he knew
אהב|ahav|he loved
עבד|avad|he worked
למד|lamad|he learned, he studied
שיחק|sichek|he played
שר|shar|he sang; sings
רקד|rakad|he danced
בישל|bishel|he cooked
קנה|kana|he bought
מכר|machar|he sold
פתח|patach|he opened
סגר|sagar|he closed
נתן|natan|he gave
לקח|lakach|he took
שאל|sha'al|he asked
ענה|ana|he answered
עזר|azar|he helped
חיכה|chika|he waited
נסע|nasa|he travelled, he drove
טס|tas|he flew
שחה|sacha|he swam
צחק|tsachak|he laughed
בכה|bacha|he cried
צייר|tsiyer / tsayar|he drew, he painted; painter
בנה|bana|he built
שילם|shilem|he paid
זכר|zachar|he remembered; male
שכח|shachach|he forgot
חיפש|chipes|he looked for
מצא|matsa|he found
ניסה|nisa|he tried
הבין|hevin|he understood
עשה|asa|he did, he made
הגיע|higi'a|he arrived
יצא|yatsa|he went out
נכנס|nichnas|he entered
חזר|chazar|he returned
גר|gar|lives (somewhere); he lived
התחיל|hitchil|he started
גמר|gamar|he finished
שלח|shalach|he sent
קיבל|kibel|he received, he got
בחר|bachar|he chose
שמר|shamar|he kept, he guarded
זרק|zarak|he threw
תפס|tafas|he caught
קפץ|kafats|he jumped
טיפס|tipes|he climbed
נח|nach|he rested
חייך|chiyech|he smiled
חיבק|chibek|he hugged
רחץ|rachats|he washed
לבש|lavash|he wore, he put on
עף|af|flew; flies
צף|tsaf|floats; floated
אחד|echad|one
שתיים|shtayim|two
שלוש|shalosh|three
ארבע|arba|four
חמש|chamesh|five
שש|shesh|six
שבע|sheva|seven
שמונה|shmone|eight
תשע|tesha|nine
עשר|eser|ten
מאה|me'a|hundred
אלף|elef|thousand
אני|ani|I
אתה|ata|you (m)
את|at|you (f)
הוא|hu|he, it
היא|hi|she, it
אנחנו|anachnu|we
אתם|atem|you (plural)
הם|hem|they (m)
הן|hen|they (f)
זה|ze|this, it (m)
זאת|zot|this (f)
כאן|kan|here
שם|sham / shem|there; name
כן|ken|yes
לא|lo|no, not
גם|gam|also, too
רק|rak|only
עוד|od|more; still
כבר|kvar|already
מאוד|me'od|very
הרבה|harbe|a lot, many
מעט|me'at|a little, few
כל|kol|all, every
אבל|aval|but
או|o|or
אם|im / em|if; mother
כי|ki|because
מה|ma|what
מי|mi|who
איפה|efo|where
מתי|matai|when
למה|lama|why
איך|ech|how
כמה|kama|how many, how much
אולי|ulai|maybe
בבקשה|bevakasha|please; you're welcome
תודה|toda|thank you
סליחה|slicha|sorry, excuse me
להתראות|lehitra'ot|goodbye, see you
כך|kach|so, like this
תוך|toch|inside; within
לך|lecha / lach|to you (m / f)
שלך|shelcha / shelach|yours (m / f)
`;
const DICT = new Map(DICT_SOURCE.trim().split(/\r?\n/).map(l => l.split('|')).filter(x => x.length === 3).map(([w, p, e]) => [w.trim(), { p: p.trim(), e: e.trim() }]));
const WORD_SOURCE = [...DICT.keys()].join(' ');
const HEB_LETTERS = 'אבגדהוזחטיכךלמםנןסעפףצץקרשת'.split('');
const WORDS = [...new Set(WORD_SOURCE.split(/\s+/))].filter(w =>
  /^[א-ת]{2,}$/.test(w) &&
  !/[ךםןףץ](?!$)/.test(w) &&   // final forms only at the end
  !/[כמנפצ]$/.test(w));         // ...and the end uses them
const WORD_LETTERS = new Map(WORDS.map(w => [w, [...new Set(w)]]));

const PREFIX_MEANING = { 'ו': 've- = and', 'ה': 'ha- = the', 'ב': 'be- = in', 'ל': 'le- = to, for', 'מ': 'mi- = from', 'ש': 'she- = that', 'כ': 'ke- = like, as' };
/* Finds a word in the dictionary, also with up to three common one-letter prefixes (e.g. ו + ב + בית). */
function lookupWord(w) {
  if (DICT.has(w)) return { base: w, pre: '', ...DICT.get(w) };
  for (let n = 1; n <= 3 && w.length - n >= 2; n++) {
    const pre = w.slice(0, n);
    if (![...pre].every(c => PREFIX_MEANING[c])) break;
    const base = w.slice(n);
    if (DICT.has(base)) return { base, pre, ...DICT.get(base) };
  }
  return null;
}

/* Reads Google's reply: [ [[translation, source, ...], ..., [null, null, null, pronunciation]], [[part of speech, [meanings], ..., base form]], ... ] */
function parseGoogle(d) {
  if (!Array.isArray(d) || !Array.isArray(d[0])) return null;
  const e = d[0].filter(s => Array.isArray(s) && typeof s[0] === 'string').map(s => s[0]).join('').trim();
  if (!e || HEB_RE.test(e)) return null;                       // no translation (Hebrew echoed back)
  const rm = d[0].find(s => Array.isArray(s) && s[0] == null && typeof s[3] === 'string');
  const b = Array.isArray(d[1]) && Array.isArray(d[1][0]) ? d[1][0] : null;
  const terms = b && Array.isArray(b[1]) ? b[1].filter(x => typeof x === 'string') : [];
  const alt = terms.filter(x => x.toLowerCase() !== e.toLowerCase()).slice(0, 4);
  return { e, p: rm ? rm[3] : '', pos: b && typeof b[0] === 'string' ? b[0] : '', alt, terms, base: b && typeof b[3] === 'string' ? b[3] : '' };
}
/* Google's dictionary part sometimes describes a different word (e.g. a noun for a verb form).
   Only show it when one of its meanings matches the translation, e.g. "books" and "book". */
function dictMatches(res) {
  const words = res.e.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 3);
  return (res.terms || []).some(t => { const tl = t.toLowerCase(); return words.some(w => w.startsWith(tl) || tl.startsWith(w)); });
}
