import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePlatformScanSummary,
  detectTutorSubject,
  detectWakeWord,
  parsePastedComments,
  resolveDefaultVoiceProfile,
  VOICE_PROFILES,
} from './cesiCapabilities';

test('parsePastedComments cleans blank lines and bullets without inventing entries', () => {
  assert.deepEqual(parsePastedComments('   \n\n  '), []);
  const parsed = parsePastedComments('- Napenda sana hii!\n2. Shilingi ngapi?\n•   \nSauti nzuri sana');
  assert.deepEqual(parsed, [
    'Napenda sana hii!',
    'Shilingi ngapi?',
    'Sauti nzuri sana',
  ]);
});

test('computePlatformScanSummary tallies real stats and marks empty platforms honestly', () => {
  const summary = computePlatformScanSummary([
    { platform: 'instagram', likes: 1200, rawComments: 'Kali sana!\nBei gani?' },
    { platform: 'tiktok', likes: 3800, rawComments: 'Lafudhi ya TZ iko poa\nNisaidie kusoma\nNzuri' },
    { platform: 'facebook', likes: 0, rawComments: '' },
    { platform: 'linkedin', likes: 0, rawComments: '' },
    { platform: 'youtube', likes: 0, rawComments: '' },
  ]);

  assert.equal(summary.totalLikes, 5000);
  assert.equal(summary.totalComments, 5);
  assert.equal(summary.scannedPlatforms, 2);
  assert.equal(summary.missingPlatforms, 3);
  assert.equal(summary.platforms.find((p) => p.platform === 'instagram')?.status, 'scanned');
  assert.equal(summary.platforms.find((p) => p.platform === 'linkedin')?.status, 'no_data');
});

test('detectWakeWord matches bilingual Alphanova greetings cleanly', () => {
  assert.equal(detectWakeWord('Hey ALPHANOVA, leo tuna kazi gani?'), true);
  assert.equal(detectWakeWord('Habari Alphanova'), true);
  assert.equal(detectWakeWord('Alphanova nisaidie'), true);
  assert.equal(detectWakeWord('Leo nimepika ugali na samaki'), false);
});

test('detectTutorSubject identifies Tanzanian and English school subjects', () => {
  assert.equal(detectTutorSubject('Nisaidie hesabu za sehemu'), 'math');
  assert.equal(detectTutorSubject('Explain photosynthesis in biology'), 'science');
  assert.equal(detectTutorSubject('Help me with English grammar tenses'), 'english');
  assert.equal(detectTutorSubject('Andika mwongozo wa insha ya Kiswahili'), 'kiswahili');
  assert.equal(detectTutorSubject('How do I learn Python coding?'), 'coding');
});

test('voice profiles include Tanzanian warm, Sanifu, and clear English presets', () => {
  assert.equal(resolveDefaultVoiceProfile('sw'), 'tz_warm');
  assert.equal(resolveDefaultVoiceProfile('en'), 'en_global');
  assert.equal(VOICE_PROFILES.tz_warm.language, 'sw');
  assert.equal(VOICE_PROFILES.tz_sanifu.language, 'sw');
  assert.equal(VOICE_PROFILES.en_global.language, 'en');
});
