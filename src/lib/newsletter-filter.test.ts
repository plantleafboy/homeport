import { describe, expect, it } from 'vitest';
import {
  EMPTY_NEWSLETTER_FILTER,
  PERMANENT_EXCLUDE_KEYWORDS,
  shouldIncludeNewsletter,
  withPermanentExclusions
} from './newsletter-filter';

describe('withPermanentExclusions', () => {
  it('always adds the permanent keywords before the user ones', () => {
    const filter = withPermanentExclusions({
      ...EMPTY_NEWSLETTER_FILTER,
      excludeKeywords: ['sale']
    });

    expect(filter.excludeKeywords).toEqual([...PERMANENT_EXCLUDE_KEYWORDS, 'sale']);
  });

  it('does not duplicate a keyword the user also added', () => {
    const filter = withPermanentExclusions({
      ...EMPTY_NEWSLETTER_FILTER,
      excludeKeywords: ['new login']
    });

    expect(filter.excludeKeywords.filter(word => word === 'new login')).toHaveLength(1);
  });
});

describe('shouldIncludeNewsletter with permanent exclusions', () => {
  const filter = withPermanentExclusions(EMPTY_NEWSLETTER_FILTER);

  it.each([
    'Confirm your email',
    'Finish setting up your account',
    'New login to Linear',
    'New sign-in to your OpenAI account',
    'Thanks for subscribing to Ahead of AI',
    'Jobs from Seek'
  ])('drops %s', subject => {
    expect(shouldIncludeNewsletter(filter, { subject })).toBe(false);
  });

  it('keeps an ordinary newsletter subject', () => {
    expect(
      shouldIncludeNewsletter(filter, { subject: 'Weekly digest: SQLite at the edge' })
    ).toBe(true);
  });
});
