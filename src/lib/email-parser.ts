import { JSDOM } from 'jsdom';
import { Readability } from '@mozilla/readability';
import sanitizeHtml from 'sanitize-html';

export interface ParsedEmailResult {
  isNewsletter: boolean;
  subject: string;
  senderName: string;
  senderEmail: string;
  snippet: string;
  rawHtml: string;
  cleanHtml: string;
  readingTimeMins: number;
}

/**
 * Classifies bulk mail as an editorial newsletter.
 *
 * There is no reliable HTML meta tag that marks a newsletter. The dependable
 * metadata is in the email headers (List-Unsubscribe, List-Id, Precedence,
 * Feedback-ID) and in ESP fingerprints (Mailchimp, Substack, Beehiiv, ...).
 * Those identify bulk mail, so we combine them with editorial content signals
 * and reject commerce-heavy or job-alert mail.
 */
export interface NewsletterClassification {
  isNewsletter: boolean;
  score: number;
  reasons: string[];
}

const BULK_HEADER_KEYS = [
  'list-unsubscribe',
  'list-id',
  'list-post',
  'list-help',
  'precedence',
  'x-campaign',
  'feedback-id',
  'x-sg-eid',
  'x-ses-message-id',
  'x-mailgun-sid',
  'x-mandrill-id'
];

const ESP_PATTERNS = [
  /list-manage\.com/i,
  /mailchi\.mp/i,
  /substack(cdn)?\.com/i,
  /beehiiv\.com/i,
  /convertkit/i,
  /ck\.page/i,
  /buttondown/i,
  /ghost\.io/i,
  /campaign-archive/i,
  /mailerlite/i,
  /klaviyo/i,
  /hubspot/i,
  /sendgrid\.net/i,
  /mailgun/i,
  /rsgsv\.net/i,
  /cmail\d+\.com/i,
  /exacttarget/i,
  /iterable/i,
  /customer\.io/i,
  /postmarkapp/i,
  /sparkpost/i,
  /mandrillapp/i,
  /mcdlv\.net/i,
  /createsend\.com/i,
  /campaign-monitor/i
];

// Commerce words matter most in the subject. Body mentions of money are normal
// in editorial newsletters (funding rounds, ticket prices), so only explicit
// promotional calls-to-action count there.
const COMMERCE_SUBJECT_PATTERNS = [
  /\b\d{1,3}\s?%\s*(off|offer|discount|savings?)\b/i,
  /(?:\$|usd|nzd|aud|gbp|€)\s?\d/i,
  /\b(dollars?|euros?|pounds?)\b/i,
  /\bsave\s+(?:\$|\d)/i,
  /\b(offer|discount|savings?)\b/i,
  /\bfree entry\b/i,
  /\bspots? (left|remaining)\b/i,
  /\b(register|book) (now|today|your)\b/i,
  /\b(hours?|hrs) left\b/i,
  /\bdon'?t miss\b/i,
  /\blast chance\b/i,
  /\blimited time\b/i,
  /\bpromo(tion)?\b/i,
  /\bcoupon\b/i,
  /\bclearance\b/i,
  /\bblack friday\b/i,
  /\bcyber monday\b/i,
  /\bdeal of the day\b/i,
  /\bexclusive (offer|deal|discount)\b/i,
  /\bsale\b/i,
  /\bevents?\b/i,
  /\bgift (guide|guides|ideas?|cards?)\b/i,
  /\bprice (drop|drops|cut|cuts|slash)\b/i,
  /\bdeals?\b/i,
  /\bbundle\b/i
];

const PROMO_BODY_PATTERNS = [
  /\bshop now\b/i,
  /\bbuy now\b/i,
  /\badd to (cart|bag)\b/i,
  /\border now\b/i,
  /\bfree shipping\b/i,
  /\bpromo code\b/i,
  /\bcoupon\b/i,
  /\bclearance\b/i,
  /\bblack friday\b/i,
  /\bcyber monday\b/i,
  /\bsale (ends|extended|is back|starts|live)\b/i,
  /\b\d{1,3}\s?%\s*(off|discount)\b/i,
  /\bsave\s+(?:\$|\d)/i,
  /\bends (tonight|tomorrow|today)\b/i,
  /\bdeal of the day\b/i,
  /\bexclusive (offer|deal|discount)\b/i
];

const JOB_PATTERNS = [
  /\bjob (alert|alerts|opportunit)/i,
  /\bnew jobs?\b/i,
  /\bjobs for you\b/i,
  /\bjobs? you applied\b/i,
  /\bnew activity in jobs\b/i,
  /\byou applied\b/i,
  /\bapplied for\b/i,
  /\byour application\b/i,
  /\bapplication (viewed|received|status|update)\b/i,
  /\binterview\b/i,
  /\bhiring\b/i
];

// Transactional mail often carries List-Unsubscribe too (AliExpress does), so
// the subject is checked before treating a bulk message as editorial.
const TRANSACTIONAL_PATTERNS = [
  /\bpackage\b/i,
  /\bshipment\b/i,
  /\btracking\b/i,
  /\bcarrier\b/i,
  /\bcustoms\b/i,
  /\bout for delivery\b/i,
  /\byour order\b/i,
  /\border #/i,
  /\binvoice\b/i,
  /\breceipt\b/i,
  /\bpayment\b/i,
  /\btransaction\b/i,
  /\bverification code\b/i,
  /\bone-time (code|password)\b/i,
  /\bpassword reset\b/i,
  /\bverify your (email|account)\b/i,
  /\bsecurity alert\b/i,
  /\bjust scheduled\b/i,
  /\bquick reminder\b/i,
  /\byour .* report\b/i,
  /\breport is (in|ready)\b/i,
  /\bperformance report\b/i,
  /\bget started\b/i,
  /\bquick steps\b/i,
  /\bwelcome!\b/i,
  /\bnew activity\b/i
];

// One-off account, policy and lead-gen mail that lands in Gmail's Primary tab.
const NOTIFICATION_SUBJECT_PATTERNS = [
  /\border \d/i,
  /\bbooking (confirmed|confirmation)\b/i,
  /\bwelcome to\b/i,
  /\bhas been (removed|changed|updated|deleted)\b/i,
  /\bupdates? to .*polic/i,
  /\byou shared\b/i,
  /\bcheck (your|up on)\b/i,
  /\bcheck out your\b/i,
  /\bupgrade\b/i,
  /\b(ebook|e-book|whitepaper)\b/i,
  /\bschema\b/i,
  /\baccount data\b/i,
  /\breminder\b/i,
  /\bsecurity code\b/i,
  /\bpassword (was )?(reset|changed)\b/i,
  /\bappointment (confirmation|confirmed|reminder)\b/i,
  /\bdeposit (has )?arrived\b/i,
  /\binvesting activity\b/i,
  /\bnew device\b/i,
  /\bmessages from sellers\b/i
];

// Platforms whose mail is inherently notifications rather than editorial.
const NOTIFICATION_SENDER_PATTERNS = [
  /meetup\.com/i,
  /eventbrite\./i,
  /playbypoint\./i,
  /analytics-noreply@google\.com/i,
  /aliexpress\.com/i,
  /mail\.indici\.nz/i
];

// Job boards send alerts under many different subjects.
const JOB_SENDER_PATTERNS = [
  /indeed\.com/i,
  /seek\.co\.nz/i,
  /linkedin\.com/i,
  /glassdoor\./i,
  /ziprecruiter\./i
];

function readHeader(headers: Map<string, unknown> | Record<string, unknown> | undefined, key: string): string {
  if (!headers) return '';

  const maybeHeaders = headers as { get?: (name: string) => unknown };
  if (typeof maybeHeaders.get === 'function') {
    try {
      const value = maybeHeaders.get(key);
      if (typeof value === 'string') return value;
      if (Array.isArray(value)) return value.join(' ');
    } catch {
      // fall through to record lookup
    }
  }

  if (headers instanceof Map) {
    const value = headers.get(key.toLowerCase());
    return typeof value === 'string' ? value : '';
  }

  const record = headers as Record<string, unknown>;
  const value = record[key.toLowerCase()] ?? record[key];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.join(' ');
  return '';
}

function stripHtml(html: string): string {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyNewsletter(input: {
  headers?: Map<string, unknown> | Record<string, unknown>;
  text?: string;
  html?: string;
  from?: string;
  subject?: string;
}): NewsletterClassification {
  const reasons: string[] = [];
  const html = (input.html || '').slice(0, 400_000);
  const text = (input.text || stripHtml(html)).slice(0, 200_000).toLowerCase();
  const subject = (input.subject || '').toLowerCase();
  const from = (input.from || '').toLowerCase();

  // 1. Bulk-mail metadata. Without it we cannot tell a newsletter from personal mail.
  const bulkSignals: string[] = [];
  for (const key of BULK_HEADER_KEYS) {
    if (readHeader(input.headers, key)) bulkSignals.push(key);
  }
  const xMailer = readHeader(input.headers, 'x-mailer');
  if (xMailer && /mailchimp|sendgrid|mailgun|klaviyo|hubspot|exacttarget|mandrill|sparkpost|postmark|constant contact|campaign monitor/i.test(xMailer)) {
    bulkSignals.push('esp-x-mailer');
  }
  if (/bulk|list|junk/i.test(readHeader(input.headers, 'precedence'))) reasons.push('precedence');
  const fingerprintSource = `${from} ${html.slice(0, 100_000)}`;
  if (ESP_PATTERNS.some(pattern => pattern.test(fingerprintSource))) {
    bulkSignals.push('esp-fingerprint');
  }

  // 2. Editorial structure.
  let editorial = 0;

  // Main identity keyword: newsletters almost always call themselves
  // newsletters. Check the subject and the opening body, where footers say
  // "you are receiving this newsletter because...". Other newsletter words are
  // handled separately below.
  const mentionsNewsletter =
    /\bnewsletter\b/i.test(subject) || /\bnewsletter\b/i.test(text.slice(0, 5000));
  if (mentionsNewsletter) { editorial++; reasons.push('newsletter-keyword'); }

  if (/\b(issue|edition|vol(ume)?\.?|no\.?)\s*#?\d+/.test(subject)) { editorial++; reasons.push('issue-number'); }
  if (/\b(digest|weekly|roundup|briefing|dispatch|journal)\b/.test(subject)) { editorial++; reasons.push('newsletter-subject'); }
  if (/view (this email |it )?in (your )?browser|view online|read (it )?online|web version/.test(text)) { editorial++; reasons.push('view-in-browser'); }

  const headingCount = (html.match(/<h[1-3][\s>]/gi) || []).length;
  if (headingCount >= 2) { editorial++; reasons.push('headings'); }

  const paragraphCount = (html.match(/<p[\s>]/gi) || []).length;
  if (paragraphCount >= 6) { editorial++; reasons.push('paragraphs'); }

  if (text.length >= 1500) { editorial++; reasons.push('long-form'); }

  const links = new Set((html.match(/href=["'](https?:\/\/[^"']+)["']/gi) || []))
    .size;
  if (links >= 8) { editorial++; reasons.push('many-links'); }

  // 3. Commerce and job signals override editorial structure.
  const commerce =
    COMMERCE_SUBJECT_PATTERNS.filter(pattern => pattern.test(subject)).length +
    PROMO_BODY_PATTERNS.filter(pattern => pattern.test(text)).length;
  if (commerce > 0) reasons.push('commerce');
  const job = JOB_PATTERNS.some(pattern => pattern.test(subject) || pattern.test(text))
    || JOB_SENDER_PATTERNS.some(pattern => pattern.test(from));
  if (job) reasons.push('job-alert');
  const transactional = TRANSACTIONAL_PATTERNS.some(pattern => pattern.test(subject))
    || NOTIFICATION_SUBJECT_PATTERNS.some(pattern => pattern.test(subject))
    || NOTIFICATION_SENDER_PATTERNS.some(pattern => pattern.test(from));
  if (transactional) reasons.push('transactional');

  // Issue numbers and explicit newsletter words in the subject are strong
  // enough to allow a sponsor mention or price in the body.
  const strongEditorialSubject =
    /\b(issue|edition|vol(ume)?\.?|no\.?)\s*#?\d+/.test(subject) ||
    /\b(newsletter|digest|weekly|roundup|briefing|dispatch|journal)\b/.test(subject);

  const hasBulkSignal = bulkSignals.length > 0;
  if (hasBulkSignal) reasons.push(...bulkSignals.slice(0, 2));

  let isNewsletter = false;
  if (!hasBulkSignal) {
    reasons.push('no-bulk-headers');
  } else if (job || transactional) {
    isNewsletter = false;
  } else if (commerce >= 2) {
    isNewsletter = false;
  } else if (commerce === 1 && !strongEditorialSubject) {
    isNewsletter = false;
  } else if (editorial >= 1) {
    isNewsletter = true;
  }

  return {
    isNewsletter,
    score: editorial - commerce - (job ? 3 : 0),
    reasons
  };
}

/**
 * Tri-layer heuristic to determine if an email is a subscription newsletter.
 * Kept as a thin wrapper around {@link classifyNewsletter}.
 */
export function isSubscriptionEmail(headers: Map<string, unknown> | Record<string, unknown>, textContent = '', from = ''): boolean {
  return classifyNewsletter({ headers, text: textContent, from }).isNewsletter;
}

/**
 * Sanitizes and strips tracking pixels & dangerous scripts from the original HTML
 * so it can be safely rendered in a sandboxed iframe.
 */
export function sanitizeOriginalHtml(html: string): string {
  if (!html) return '';

  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      'img', 'style', 'table', 'tbody', 'thead', 'tr', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'span', 'div', 'section', 'article', 'center'
    ]),
    allowedAttributes: {
      '*': ['style', 'class', 'align', 'valign', 'width', 'height', 'bgcolor', 'border', 'cellpadding', 'cellspacing', 'id'],
      a: ['href', 'name', 'target', 'title'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading']
    },
    transformTags: {
      img: (tagName, attribs) => {
        // Drop 1x1 or hidden tracking pixels
        const w = parseInt(attribs.width || '10', 10);
        const h = parseInt(attribs.height || '10', 10);
        if (w <= 2 && h <= 2) {
          return { tagName: 'span', attribs: { style: 'display:none;' } };
        }
        const cleanAttribs: Record<string, string> = {
          ...attribs,
          style: attribs.style || '',
          loading: 'lazy',
          referrerPolicy: 'no-referrer'
        };
        return {
          tagName: 'img',
          attribs: cleanAttribs
        };
      },
      a: (tagName, attribs) => ({
        tagName: 'a',
        attribs: {
          ...attribs,
          target: '_blank',
          rel: 'noopener noreferrer'
        }
      })
    }
  });
}

/**
 * Extracts clean article body using Mozilla Readability for the AI Themed view.
 */
export function extractCleanArticleHtml(html: string, fallbackText: string = ''): string {
  if (!html) {
    return fallbackText ? `<p>${fallbackText.replace(/\n\n+/g, '</p><p>')}</p>` : '';
  }

  try {
    const dom = new JSDOM(html);
    const reader = new Readability(dom.window.document);
    const article = reader.parse();

    if (article && article.content) {
      // Further sanitize the extracted article content
      return sanitizeHtml(article.content, {
        allowedTags: ['p', 'b', 'i', 'strong', 'em', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'code', 'pre', 'hr'],
        allowedAttributes: {
          a: ['href', 'target'],
          img: ['src', 'alt']
        },
        transformTags: {
          a: (tagName, attribs) => ({
            tagName: 'a',
            attribs: { ...attribs, target: '_blank', rel: 'noopener noreferrer' }
          }),
          img: (tagName, attribs) => ({
            tagName: 'img',
            attribs: { ...attribs, loading: 'lazy', referrerPolicy: 'no-referrer', style: 'max-width:100%;height:auto;border-radius:6px;margin:16px 0;' }
          })
        }
      });
    }
  } catch (err) {
    console.error('Readability extraction failed, falling back:', err);
  }

  // Fallback to basic sanitized HTML or text
  return sanitizeHtml(html, {
    allowedTags: ['p', 'b', 'i', 'strong', 'em', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'a', 'hr'],
    allowedAttributes: { a: ['href', 'target'] }
  });
}

/**
 * Computes estimated reading time in minutes based on word count.
 */
export function calculateReadingTime(text: string): number {
  const words = text.trim().split(/\s+/).length;
  const time = Math.ceil(words / 200);
  return Math.max(1, time);
}
