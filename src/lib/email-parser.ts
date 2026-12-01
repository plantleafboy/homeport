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
 * Tri-layer heuristic to determine if an email is a subscription newsletter.
 */
export function isSubscriptionEmail(headers: Map<string, unknown> | Record<string, unknown>, textContent = '', from = ''): boolean {
  const getHeader = (key: string): string => {
    if (headers instanceof Map) {
      const val = headers.get(key.toLowerCase());
      return typeof val === 'string' ? val : '';
    }
    const val = (headers as Record<string, unknown>)[key.toLowerCase()] || (headers as Record<string, unknown>)[key];
    return typeof val === 'string' ? val : '';
  };

  // 1. Definite newsletter headers
  if (getHeader('list-unsubscribe') || getHeader('list-id') || getHeader('list-post')) {
    return true;
  }

  // 2. Precedence / bulk headers
  const precedence = getHeader('precedence').toLowerCase();
  if (precedence === 'bulk' || precedence === 'list') {
    return true;
  }

  // 3. Known newsletter sender domains or ESP indicators
  const knownEspKeywords = ['substack.com', 'beehiiv.com', 'mailchimp', 'convertkit', 'buttondown.email', 'ghost.io', 'campaign-monitor', 'mailerlite', 'klaviyo'];
  const lowerFrom = from.toLowerCase();
  if (knownEspKeywords.some(esp => lowerFrom.includes(esp))) {
    return true;
  }

  // 4. Body heuristics: presence of standard footer terms
  const lowerBody = textContent.toLowerCase();
  const hasUnsubscribeText = lowerBody.includes('unsubscribe') || lowerBody.includes('opt out') || lowerBody.includes('email preferences');
  const hasNewsletterContext = lowerBody.includes('view in browser') || lowerBody.includes('view online') || lowerBody.includes('newsletter');

  if (hasUnsubscribeText && hasNewsletterContext) {
    return true;
  }

  return false;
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
