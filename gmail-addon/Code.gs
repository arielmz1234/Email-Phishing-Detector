// Gmail runs showStart when an email is opened. Nothing is read or sent until the button is clicked.
function showStart() {
  return card("Is this email trying to trick you?", [
    text("This sends the open email to your Phishing Check server. Its text isn't saved."),
    button("Check this email"),
  ]);
}

function checkEmail(event) {
  let result;
  try {
    result = scan(readOriginal(event));
  } catch (error) {
    console.error(error);
    result = { error: "Could not check this email. Please try again." };
  }
  const newCard = result.error
    ? card("Not checked", [text(clean(result.error)), button("Try again")])
    : resultCard(result);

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
  // The address changes when the servers are rebuilt, so it's a setting and not part of the code.
  const server = PropertiesService.getScriptProperties().getProperty("SERVER_URL");
  if (!server) return { error: "The server's address is missing. Set SERVER_URL in the project settings." };

  const response = UrlFetchApp.fetch(server.replace(/\/+$/, "") + "/scan", {
    method: "post",
    contentType: "text/plain; charset=utf-8",
    payload: rawEmail,
    headers: { Cookie: "visitor=" + visitorId() },
    muteHttpExceptions: true, // gives us the server's own error message
  });
  return JSON.parse(response.getContentText());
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

function resultCard({ score, verdict, findings }) {
  const color = score >= 60 ? "#b0271f" : score >= 30 ? "#7c4a00" : "#0b6845";
  const signs = findings.map(({ check, message, points }) =>
    CardService.newDecoratedText()
      .setTopLabel(check + (points ? " +" + points : ""))
      .setText(clean(message))
      .setWrapText(true)
  );
  return card(score + "/100", [
    text('<b><font color="' + color + '">' + clean(verdict) + "</font></b>"),
    ...(signs.length ? signs : [text("No warning signs found.")]),
    button("Check again"),
  ]);
}

// Cards understand some HTML, so a scammer's text could add a link here. This makes it plain text.
function clean(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function card(title, widgets) {
  const section = CardService.newCardSection();
  widgets.forEach((widget) => section.addWidget(widget));
  return CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle(title))
    .addSection(section)
    .build();
}

function text(html) {
  return CardService.newTextParagraph().setText(html);
}

function button(label) {
  const action = CardService.newAction().setFunctionName("checkEmail");
  return CardService.newTextButton().setText(label).setOnClickAction(action);
}
