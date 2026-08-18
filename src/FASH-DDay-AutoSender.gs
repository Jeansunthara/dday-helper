/**
 * D-Day Helper — Auto-Sender (Gmail + SeaTalk)
 * --------------------------------------------------------------
 * For each Gmail draft whose subject starts with "[FASH D-Day Monitor]",
 * this script:
 *   (a) Posts the "Quick View" narrative PLUS the "MS Overall" table
 *       to a SeaTalk group webhook as one text message. SeaTalk 3.67+
 *       renders pipe-syntax markdown tables in text messages, so the table
 *       ships as real text — no separate image post needed.
 *   (b) Sends the Gmail draft to the recipients.
 *
 * This is the "last mile" of the pipeline. Upstream, a Claude Cowork
 * scheduled task reads the live performance sheet every hour during D-Day,
 * writes the analysis, and leaves it as a Gmail draft. This script picks the
 * draft up within 5 minutes and fans it out to email + chat.
 *
 * Trigger: time-driven, every 5 minutes.
 * RESTRICT_TO_DDAY checks month == date, so it self-activates on any N.N
 * campaign date (1.1, 2.2, ... 12.12) with no reconfiguration.
 *
 * NOTE: this is a sanitised copy published for a work-sharing submission.
 * The live sheet ID and SeaTalk webhook are not included; both are supplied
 * at runtime via Script Properties.
 *
 * Owner: Jean Sunthara
 * Setup:
 *   1) Paste this file into your Apps Script project.
 *   2) Project Settings -> Script Properties -> add SEATALK_WEBHOOK_URL
 *      and SHEET_URL.
 *   3) Run `testSeaTalk` to verify text + table posting.
 *   4) Triggers -> time-driven on sendDDayDrafts, every 5 min.
 */

const SUBJECT_PREFIX = '[FASH D-Day Monitor]';
const SEATALK_WEBHOOK_PROPERTY = 'SEATALK_WEBHOOK_URL';
const SHEET_URL_PROPERTY = 'SHEET_URL';

// true = only send on N.N dates (1.1, 2.2, ..., 12.12). Set false to test off-D-Day.
const RESTRICT_TO_DDAY = true;

// true = post to SeaTalk in addition to email. Set false to disable SeaTalk.
const POST_TO_SEATALK = true;

function sendDDayDrafts() {
  if (RESTRICT_TO_DDAY) {
    const now = new Date();
    if (now.getMonth() + 1 !== now.getDate()) {
      Logger.log('Not a D-Day. Skipping.');
      return;
    }
  }

  const drafts = GmailApp.getDrafts();
  let sentCount = 0;

  drafts.forEach(function (draft) {
    try {
      const msg = draft.getMessage();
      const subject = msg.getSubject() || '';
      if (!subject.startsWith(SUBJECT_PREFIX)) return;

      // 1) Post to SeaTalk first (narrative + MS Overall table in one text
      // message). If it fails, log and still send the email — email is the
      // system of record, chat is the nudge.
      if (POST_TO_SEATALK) {
        try {
          postTextToSeaTalk(subject, msg.getPlainBody());
          Logger.log('Posted text (incl. table) to SeaTalk: ' + subject);
        } catch (e) {
          Logger.log('SeaTalk text post failed (continuing): ' + e.toString());
        }
      }

      // 2) Send the Gmail draft
      draft.send();
      sentCount++;
      Logger.log('Sent email: ' + subject);
    } catch (err) {
      Logger.log('Error on draft: ' + err.toString());
    }
  });

  Logger.log('Done. Sent ' + sentCount + ' draft(s).');
}

function postTextToSeaTalk(subject, plainBody) {
  const url = getProp(SEATALK_WEBHOOK_PROPERTY);
  const sheetUrl = getProp(SHEET_URL_PROPERTY);
  const body = extractSeaTalkContent(plainBody);
  const content =
    subject + '\n\n' + body + '\n\nKey Seller detail + live sheet: ' + sheetUrl;

  const payload = {
    tag: 'text',
    text: { content: content, at_all: false }
  };
  postToSeaTalk(url, payload);
}

function postToSeaTalk(url, payload) {
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  const code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('SeaTalk webhook returned ' + code + ': ' + response.getContentText());
  }
}

function getProp(name) {
  const value = PropertiesService.getScriptProperties().getProperty(name);
  if (!value) {
    throw new Error(
      'Script Property "' + name + '" is not set. Add it under ' +
        'Project Settings -> Script Properties.'
    );
  }
  return value;
}

/**
 * Pull the SeaTalk-shareable sections from the plain-text email body: Quick
 * View, In danger, Outperforming, Watch-outs, AND the MS Overall markdown
 * table. SeaTalk 3.67+ renders pipe-syntax tables in text messages, so this
 * ships as real text instead of a rendered image.
 *
 * The plain-text body uses SeaTalk markdown: *Section* for bold headers, "* "
 * for bullets, and a pipe table for MS Overall. We extract from "*Quick View*"
 * through to the marker "*Key Seller Highlights*" — that table stays
 * HTML-email-only (it's long and best kept out of a chat group).
 */
function extractSeaTalkContent(plainBody) {
  const startMarker = '*Quick View*';
  const endMarker = '*Key Seller Highlights*';
  const start = plainBody.indexOf(startMarker);
  if (start < 0) {
    // Fallback for older drafts without the asterisk wrapping
    const altStart = plainBody.indexOf('Quick View');
    if (altStart < 0) return plainBody.substring(0, 2500);
    const altEnd = plainBody.indexOf('Key Seller Highlights', altStart);
    if (altEnd < 0) return plainBody.substring(altStart, altStart + 2500);
    return plainBody.substring(altStart, altEnd).trim();
  }
  const end = plainBody.indexOf(endMarker, start);
  if (end < 0) return plainBody.substring(start, start + 3000);
  return plainBody.substring(start, end).trim();
}

// ─── Test helpers — run these manually from the editor ────────────────────

/** Sends a single text+table test message to SeaTalk. */
function testSeaTalk() {
  postTextToSeaTalk(
    '[FASH D-Day Monitor] Test ping',
    '*Quick View*\nHello from Apps Script.\n\n' +
      '*MS Overall*\n\n' +
      '| Scope | D.D GMV | %TTG | %RR | %MoM |\n' +
      '| --- | --- | --- | --- | --- |\n' +
      '| *Total Cluster* | *1,000,000* | *104%* | *90%* | *-3.9%* |\n' +
      '| Seller Type A | 500,000 | 103% | 🔴87% | -3.1% |\n\n' +
      '*Key Seller Highlights*\n(rest stripped)'
  );
  Logger.log('Text + table test posted. Check the SeaTalk group.');
}

/** Lists drafts without sending — useful for verifying subject matching. */
function dryRun() {
  const drafts = GmailApp.getDrafts();
  drafts.forEach(function (draft) {
    const msg = draft.getMessage();
    const subject = msg.getSubject() || '';
    const match = subject.startsWith(SUBJECT_PREFIX);
    Logger.log((match ? '[WOULD SEND] ' : '[skip]       ') + subject);
  });
}
