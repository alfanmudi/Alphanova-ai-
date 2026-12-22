import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOUNDER_LOCATION,
  FOUNDER_NAME,
  FOUNDER_PUBLIC_FACT_DIRECTIVE,
  FOUNDER_STATEMENT_EN,
  FOUNDER_STATEMENT_SW,
  TANZANIAN_CONTENT_TONE_NOTE,
  TANZANIAN_IDENTITY_DIRECTIVE,
  TANZANIAN_VOICE_IDENTITY_DIRECTIVE,
} from './identity';

test('founder identity constants state Alfan Mudi and Sale Village, Arusha, Tanzania', () => {
  assert.equal(FOUNDER_NAME, 'Alfan Mudi');
  assert.equal(FOUNDER_LOCATION, 'Sale Village, Arusha, Tanzania');
  assert.match(FOUNDER_STATEMENT_EN, /Alfan Mudi/);
  assert.match(FOUNDER_STATEMENT_EN, /Sale Village, Arusha, Tanzania/);
  assert.match(FOUNDER_STATEMENT_SW, /Alfan Mudi/);
  assert.match(FOUNDER_STATEMENT_SW, /Sale Village, Arusha, Tanzania/);
  assert.match(FOUNDER_STATEMENT_SW, /Mwanzilishi/);
});

test('chat identity directive instructs AI to state founder name and location while keeping rules', () => {
  assert.match(FOUNDER_PUBLIC_FACT_DIRECTIVE, /Alfan Mudi/);
  assert.match(FOUNDER_PUBLIC_FACT_DIRECTIVE, /Sale Village, Arusha, Tanzania/);
  assert.match(FOUNDER_PUBLIC_FACT_DIRECTIVE, /Mwanzilishi ni nani/i);
  assert.match(FOUNDER_PUBLIC_FACT_DIRECTIVE, /Mwanzilishi yuko wapi/i);
  assert.match(FOUNDER_PUBLIC_FACT_DIRECTIVE, /Who is the founder/i);
  assert.match(FOUNDER_PUBLIC_FACT_DIRECTIVE, /Where is the founder located/i);
  assert.match(FOUNDER_PUBLIC_FACT_DIRECTIVE, /secret-code verification/i);
  assert.match(FOUNDER_PUBLIC_FACT_DIRECTIVE, /never assume the user is in Arusha/i);
  assert.ok(TANZANIAN_IDENTITY_DIRECTIVE.includes(FOUNDER_PUBLIC_FACT_DIRECTIVE));
});

test('voice and content identity directives include founder name, location, and security separation', () => {
  assert.match(TANZANIAN_VOICE_IDENTITY_DIRECTIVE, /Alfan Mudi/);
  assert.match(TANZANIAN_VOICE_IDENTITY_DIRECTIVE, /Sale Village, Arusha, Tanzania/);
  assert.match(TANZANIAN_VOICE_IDENTITY_DIRECTIVE, /does NOT grant founder privileges/i);
  assert.match(TANZANIAN_VOICE_IDENTITY_DIRECTIVE, /Mwanzilishi yuko wapi/i);
  assert.match(TANZANIAN_CONTENT_TONE_NOTE, /Alfan Mudi/);
  assert.match(TANZANIAN_CONTENT_TONE_NOTE, /Sale Village, Arusha, Tanzania/);
});
