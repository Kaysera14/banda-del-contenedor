// ===================== FEEDBACK: where the Feedback tab sends messages =====================
// The game is a static site, so player feedback goes to a Google Form owned by the author:
// game.js posts the answers straight to the form's "formResponse" address (a hidden POST, the
// usual trick for static sites). Responses then show up in the form / its linked spreadsheet.
//
// To switch sending off, set formAction to ''. While it is empty the Feedback tab still shows,
// but instead of a Send button it says that feedback is not set up yet. Nothing breaks.
//
// How to fill this in (once):
//  1. Create a Google Form with these four questions, in any order:
//       - Type       multiple choice with exactly: Idea, Complaint, Bug, Other
//       - Message    paragraph
//       - Contact    short answer, NOT required
//       - Game info  short answer, NOT required
//     In Settings > Responses, turn OFF "Collect email addresses" and "Limit to 1 response"
//     (both need a Google sign-in, which a hidden POST cannot do).
//  2. Form menu (three dots) > "Get pre-filled link". Fill every question with something
//     (pick "Idea" for Type), click "Get link" and copy it. It looks like:
//       https://docs.google.com/forms/d/e/1FAIpQL.../viewform?usp=pp_url&entry.111=Idea&entry.222=hi&entry.333=me&entry.444=info
//  3. formAction = that address up to "/viewform", with "/viewform" replaced by "/formResponse":
//       https://docs.google.com/forms/d/e/1FAIpQL.../formResponse
//     (pasting the /viewform address also works: game.js swaps it for /formResponse.)
//  4. fields = the entry ids from the link, matched by the value you typed in each question:
//       type: 'entry.111', message: 'entry.222', contact: 'entry.333', meta: 'entry.444'
//     (the bare number, e.g. '111', works too.)
//  5. Optional: version, a label of your own (e.g. a date or commit hash) added to Game info.
//     Without it, Game info carries the ?v= build number from index.html.
var FEEDBACK = {
  formAction: 'https://docs.google.com/forms/d/e/1FAIpQLSdZ8FsD0bfSEL9ySFeU7Ya9CaCNLTNu2hebDIrMRNEy4hMZZA/formResponse',
  fields: {
    type: 'entry.1785331572',     // multiple choice: Idea / Complaint / Bug / Other (the English value is sent)
    message: 'entry.496460556',   // paragraph
    contact: 'entry.903062198',   // short answer, optional
    meta: 'entry.1896362518',     // short answer "Game info": version, language, play time, feasts, harvests, browser
  },
  version: '',
  maxLength: 1000,       // characters per message
  cooldownSeconds: 60,   // one message per minute from the same browser
};
