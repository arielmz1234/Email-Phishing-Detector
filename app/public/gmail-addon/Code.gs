// The website fills this in when you copy the code from it.
const SERVER_URL = "";

const BLUE = "#1257a6";

// Gmail runs showHome when the panel is opened and no email is open.
function showHome(event) {
  const words = wordsFor(event);
  const section = CardService.newCardSection()
    .addWidget(picture("start", "Phishing Check"))
    .addWidget(paragraph(words, `<b>${words.openFirst}</b>`))
    .addWidget(paragraph(words, words.howToStart));
  return [card(words, [section])];
}

// Gmail runs showStart when an email is opened. Nothing is read or sent until the button is clicked.
function showStart(event) {
  const words = wordsFor(event);
  const section = CardService.newCardSection()
    .addWidget(picture("start", "Phishing Check"))
    .addWidget(paragraph(words, `<b>${words.question}</b>`))
    .addWidget(paragraph(words, words.privacy));
  return card(words, [section], words.check);
}

function checkEmail(event) {
  const words = wordsFor(event);
  let newCard;
  try {
    newCard = resultCard(words, scan(readOriginal(event)));
  } catch (error) {
    console.error(error);
    const reason = words.problems[error.status] || words.problems.other;
    newCard = card(words, [CardService.newCardSection().addWidget(paragraph(words, reason))], words.tryAgain);
  }
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(newCard))
    .build();
}

// The token works only for the email that is open now, and only for a short time.
function readOriginal(event) {
  GmailApp.setCurrentMessageAccessToken(event.gmail.accessToken);
  return GmailApp.getMessageById(event.gmail.messageId).getRawContent();
}

function scan(rawEmail) {
  if (!server()) throw Object.assign(new Error("No server address"), { status: "noAddress" });
  const response = UrlFetchApp.fetch(server() + "/scan", {
    method: "post",
    contentType: "text/plain; charset=utf-8",
    payload: rawEmail,
    headers: { Cookie: "visitor=" + visitorId() },
    muteHttpExceptions: true, // so we can explain the problem ourselves
  });
  const status = response.getResponseCode();
  if (status !== 200) throw Object.assign(new Error("The server answered " + status), { status });
  return JSON.parse(response.getContentText());
}

function server() {
  const address = SERVER_URL || PropertiesService.getScriptProperties().getProperty("SERVER_URL") || "";
  return address.replace(/\/+$/, "");
}

// The same kind of random ID as the website's cookie, so each person has a private history.
function visitorId() {
  const mine = PropertiesService.getUserProperties();
  let id = mine.getProperty("visitor");
  if (!id) {
    id = Utilities.getUuid();
    mine.setProperty("visitor", id);
  }
  return id;
}

// ---- What the panel looks like. The pictures come from our website, drawn in its style.

function resultCard(words, { sender, score, findings }) {
  const level = score >= 60 ? "high" : score >= 30 ? "medium" : "low";
  const color = { high: "#b0271f", medium: "#7c4a00", low: "#0b6845" }[level];
  const { verdict, advice } = words.levels[level];

  const summary = CardService.newCardSection();
  // A conversation can hold emails from several people, so say whose email this is.
  if (sender) summary.addWidget(paragraph(words, words.checked(alone(clean(sender)))));
  summary
    .addWidget(picture("score-" + score, words.score(score)))
    .addWidget(paragraph(words, `<b><font color="${color}">${verdict}</font></b><br>${advice}`));

  const signs = CardService.newCardSection().setHeader(words.signs(findings.length));
  findings.forEach((finding, index) => {
    if (index) signs.addWidget(CardService.newDivider());
    signs.addWidget(signRow(words, finding));
  });
  return card(words, findings.length ? [summary, signs] : [summary], words.checkAgain);
}

function signRow(words, { check, type, message, details, points }) {
  const icon = CardService.newIconImage().setIconUrl(`${server()}/gmail-addon/images/${check}.png`);
  const translate = words.messages[type];
  const text = translate && details ? translate(...details.map((part) => alone(clean(part)))) : clean(message);
  const label = words.checks[check] + (points ? " " + alone("+" + points) : "");
  return CardService.newDecoratedText()
    .setStartIcon(icon)
    .setTopLabel(inDirection(words, label))
    .setText(inDirection(words, text))
    .setWrapText(true);
}

function picture(name, description) {
  return CardService.newImage()
    .setImageUrl(`${server()}/gmail-addon/images/${name}.png`)
    .setAltText(description);
}

function paragraph(words, html) {
  return CardService.newTextParagraph().setText(inDirection(words, html));
}

// The buttons at the bottom: the main one, and a link to the website on every card.
function card(words, sections, checkLabel) {
  const { FILLED, OUTLINED } = CardService.TextButtonStyle;
  const website = CardService.newTextButton()
    .setText(words.website)
    .setOpenLink(CardService.newOpenLink().setUrl(server() + "/"));

  const footer = CardService.newFixedFooter();
  if (checkLabel) {
    const check = CardService.newTextButton()
      .setText(checkLabel)
      .setTextButtonStyle(FILLED)
      .setBackgroundColor(BLUE)
      .setOnClickAction(CardService.newAction().setFunctionName("checkEmail"));
    footer.setPrimaryButton(check);
    if (server()) footer.setSecondaryButton(website.setTextButtonStyle(OUTLINED));
  } else {
    footer.setPrimaryButton(website.setTextButtonStyle(FILLED).setBackgroundColor(BLUE));
  }

  const builder = CardService.newCardBuilder().setFixedFooter(footer);
  sections.forEach((section) => builder.addSection(section));
  return builder.build();
}

// Cards understand some HTML, so a scammer's text could add a link here. This makes it plain text.
function clean(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Invisible marks. They keep each sentence in its own direction, and stop an English address inside
// a Hebrew sentence from mixing up the order of the words.
function inDirection(words, text) {
  return (words.isRightToLeft ? "\u2067" : "\u2066") + text + "\u2069";
}

function alone(text) {
  return "\u2068" + text + "\u2069";
}

// ---- Every text, in both languages. Gmail in any other language gets English.

function wordsFor(event) {
  const language = ((event.commonEventObject || {}).userLocale || "en").toLowerCase();
  return /^(he|iw)\b/.test(language) ? HEBREW : ENGLISH; // "iw" is an old code for Hebrew
}

const ENGLISH = {
  isRightToLeft: false,
  openFirst: "Open an email first",
  howToStart: "Open the email you want to check, and then click “Check this email” here.",
  website: "Our website",
  question: "Is this email trying to trick you?",
  privacy: "Nothing is sent until you click. The email's text isn't saved.",
  check: "Check this email",
  checkAgain: "Check again",
  tryAgain: "Try again",
  checked: (sender) => `Checked the email from ${sender}`,
  score: (score) => `Risk score: ${score} out of 100`,
  signs: (count) => (count === 1 ? "1 warning sign" : `${count} warning signs`),
  levels: {
    high: { verdict: "Likely phishing", advice: "Don't click its links, open its files or reply." },
    medium: { verdict: "Suspicious", advice: "Check with the sender in another way before you act." },
    low: { verdict: "No strong signs of phishing", advice: "A low score doesn't prove that an email is safe." },
  },
  checks: { sender: "Sender", links: "Links", wording: "Wording", attachments: "Attachments", history: "History" },
  messages: {}, // the server's own messages are already in English
  problems: {
    413: "This email is too big. The limit is 10 MB.",
    422: "This email is too complex to check.",
    503: "We're very busy right now. Please try again in a moment.",
    noAddress: "The server's address is missing. Copy the code from the website again.",
    other: "Could not check this email. Please try again.",
  },
};

const HEBREW = {
  isRightToLeft: true,
  openFirst: "קודם צריך לפתוח מייל",
  howToStart: "פותחים את המייל שרוצים לבדוק, ואז לוחצים כאן על ״בדיקת המייל״.",
  website: "לאתר שלנו",
  question: "המייל הזה מנסה לעבוד עליכם?",
  privacy: "שום דבר לא נשלח עד שלוחצים. תוכן המייל לא נשמר.",
  check: "בדיקת המייל",
  checkAgain: "בדיקה חוזרת",
  tryAgain: "ניסיון נוסף",
  checked: (sender) => `נבדק המייל מאת ${sender}`,
  score: (score) => `ציון סיכון: ${score} מתוך 100`,
  signs: (count) => (count === 1 ? "סימן אזהרה אחד" : `${count} סימני אזהרה`),
  levels: {
    high: { verdict: "כנראה פישינג", advice: "לא ללחוץ על קישורים, לא לפתוח קבצים ולא להשיב." },
    medium: { verdict: "חשוד", advice: "כדאי לברר עם השולח בדרך אחרת לפני שעושים משהו." },
    low: { verdict: "אין סימנים חזקים לפישינג", advice: "ציון נמוך לא מוכיח שהמייל בטוח." },
  },
  checks: { sender: "שולח", links: "קישורים", wording: "ניסוח", attachments: "קבצים מצורפים", history: "היסטוריה" },
  messages: {
    forged_sender: (address) => `לפי ספק המייל, הכתובת ${address} כנראה מזויפת (בדיקת DMARC נכשלה)`,
    lookalike_sender: (address, brand) => `כתובת השולח ${address} מחקה את ${brand}`,
    false_name: (name, domain) => `השולח מציג את עצמו בשם ${name}, אבל כותב מ-${domain}`,
    shared_sender: (domain) => `השולח כותב מ-${domain}, שירות שבו כל אחד יכול לפתוח כתובת`,
    unproven_sender: (address) => `ספק המייל לא הצליח לאשר שהכתובת ${address} אמיתית`,
    known_phishing_site: (site) => `קישור לאתר פישינג מוכר: ${site}`,
    lookalike_link: (site, brand) => `שם האתר ${site} מחקה את ${brand}`,
    free_hosting: (site) => `קישור לשירות שבו כל אחד יכול לפתוח דף: ${site}`,
    ip_link: (site) => `קישור לכתובת IP (${site}) במקום לשם של אתר`,
    at_sign: (site) => `כל מה שלפני ה-@ הוא הסוואה, והקישור מוביל בעצם אל ${site}`,
    brand_mismatch: (shown, site) => `הקישור מציג ${shown} אבל מוביל אל ${site}`,
    link_mismatch: (shown, site) => `הקישור מציג ${shown} אבל מוביל אל ${site}`,
    odd_letters: (site) => `בשם האתר יש אותיות מיוחדות שיכולות לחקות אותיות אחרות: ${site}`,
    rare_ending: (site) => `סיומת אתר שנפוצה בהונאות: ${site}`,
    short_link: (site) => `קישור מקוצר מסתיר לאן הוא באמת מוביל: ${site}`,
    generic_greeting: (phrases) => `פנייה כללית, בלי השם שלכם: ${phrases}`,
    asks_secrets: (phrases) => `מבקש פרטים אישיים: ${phrases}`,
    threat: (phrases) => `מאיים בבעיה: ${phrases}`,
    money_bait: (phrases) => `מפתה בכסף או בפרס: ${phrases}`,
    urgency: (phrases) => `מדגיש שצריך לפעול מהר: ${phrases}`,
    disguised_program: (file) => `תוכנה שמתחזה למסמך: ${file}`,
    program_file: (file) => `קובץ שיכול להריץ קוד על המחשב: ${file}`,
    macro_file: (file) => `קובץ אופיס שיכול להריץ קוד מוסתר: ${file}`,
    web_page_file: (file) => `דף אינטרנט מצורף, נפוץ בדפי התחברות מזויפים: ${file}`,
    archive_file: (file) => `קובץ דחוס, אי אפשר לראות מה יש בו: ${file}`,
    past_bad_site: (site) => `האתר ${site} הופיע גם במייל קודם שבדקתם ושכנראה היה פישינג`,
    past_bad_sender: (count) => `מיילים קודמים מהשולח הזה שנראו כמו פישינג: ${count}`,
  },
  problems: {
    413: "המייל גדול מדי. המגבלה היא 10MB.",
    422: "המייל מורכב מדי לבדיקה.",
    503: "יש עומס כרגע. כדאי לנסות שוב בעוד רגע.",
    noAddress: "חסרה כתובת השרת. צריך להעתיק שוב את הקוד מהאתר.",
    other: "לא הצלחנו לבדוק את המייל. כדאי לנסות שוב.",
  },
};
