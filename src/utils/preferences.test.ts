import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USER_PREFERENCES,
  findUserPreferenceEntry,
  formatDarkModeForSheet,
  formatEntryPageForSheet,
  getSavedPreferences,
  normalizePreferenceUserKey,
  parseCommunicationMethod,
  parseDarkModeValue,
  parseEntryPage,
  resolveUserPreferences,
  savePreferences,
  upsertPreferenceEntry,
} from './preferences';
import { parseConfigCsv, parsePlayersCsv, parsePreferencesCsv } from '../data/leagueData';

function createMockWindow() {
  const data = new Map<string, string>();
  return {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
      removeItem: (key: string) => {
        data.delete(key);
      },
    },
  };
}

test('DEFAULT_USER_PREFERENCES matches sheet defaults (light, email, scorecard)', () => {
  assert.deepEqual(DEFAULT_USER_PREFERENCES, {
    darkMode: false,
    defaultEntryPage: 'card',
    communicationMethod: 'email',
  });
});

test('parseDarkModeValue enables dark mode only for "yes"', () => {
  assert.equal(parseDarkModeValue('yes'), true);
  assert.equal(parseDarkModeValue(' YES '), true);
  assert.equal(parseDarkModeValue('Yes'), true);
  assert.equal(parseDarkModeValue('no'), false);
  assert.equal(parseDarkModeValue(''), false);
  assert.equal(parseDarkModeValue('true'), false);
  assert.equal(parseDarkModeValue('dark'), false);
  assert.equal(parseDarkModeValue(null), false);
});

test('parseEntryPage and parseCommunicationMethod accept valid sheet and app values', () => {
  assert.equal(parseEntryPage('card'), 'card');
  assert.equal(parseEntryPage('Scorecard'), 'card');
  assert.equal(parseEntryPage(' HOLE '), 'hole');
  assert.equal(parseEntryPage('Hole Scores'), 'hole');
  assert.equal(parseEntryPage('summary'), null);
  assert.equal(parseEntryPage(''), null);
  assert.equal(parseEntryPage(null), null);

  assert.equal(parseCommunicationMethod('text'), 'text');
  assert.equal(parseCommunicationMethod('Email'), 'email');
  assert.equal(parseCommunicationMethod(' both '), 'both');
  assert.equal(parseCommunicationMethod('phone'), null);
  assert.equal(parseCommunicationMethod(123), null);

  assert.equal(formatDarkModeForSheet(true), 'yes');
  assert.equal(formatDarkModeForSheet(false), 'no');
  assert.equal(formatEntryPageForSheet('card'), 'scorecard');
  assert.equal(formatEntryPageForSheet('hole'), 'hole');
});

test('parseConfigCsv resolves Players key by GID and ignores Roles, Contacts, and Preferences', () => {
  const csv = [
    'Key,URL/Gid',
    'Preferences,123456789',
    'Contacts,555444333',
    'Players,987654321',
    'Roles,111222333',
  ].join('\n');
  const parsed = parseConfigCsv(csv);
  assert.ok(parsed.playersUrl?.includes('gid=987654321'));
  assert.equal('preferencesUrl' in parsed, false);
  assert.equal('contactsUrl' in parsed, false);

  const legacyOnly = parseConfigCsv(
    ['Key,URL/Gid', 'Roles,111222333', 'Contacts,555444333', 'Preferences,123456789'].join('\n')
  );
  assert.equal(legacyOnly.playersUrl, undefined);
});

test('parsePlayersCsv parses teams, subs, roles, contacts, preferences from unified Players sheet without corrupting handicaps', () => {
  const csv = [
    'Name,Team,Type,Email,Text Number,Text Carrier,Dark Mode,Communication Method,Default Hole Entry',
    'Pete,1,Admin,pete@example.com,(555) 111-2222,@txt.att.net,yes,both,scorecard',
    'James L,Team 2,Admin,,,,,,',
    'Mark T,1,Player,mark@example.com,5553334444,vtext.com,no,text,hole',
    'Tiger,,Sub,,,,,,',
  ].join('\n');
  const parsed = parsePlayersCsv(csv);
  assert.equal(parsed.hasTeamColumn, true);
  assert.equal(parsed.teams.length, 2);
  assert.equal(parsed.teams[0].name, 'Team 1');
  assert.deepEqual(
    parsed.teams[0].players.map((p) => p.name),
    ['Pete', 'Mark T']
  );
  assert.equal(Number.isNaN(parsed.teams[0].players[0].handicap), true);
  assert.equal(parsed.teams[1].name, 'Team 2');
  assert.deepEqual(
    parsed.teams[1].players.map((p) => p.name),
    ['James L']
  );
  assert.deepEqual(parsed.roles, [
    { name: 'Pete', type: 'Admin' },
    { name: 'James L', type: 'Admin' },
    { name: 'Mark T', type: 'Player' },
    { name: 'Tiger', type: 'Sub' },
  ]);
  assert.deepEqual(parsed.contacts[0], {
    name: 'Pete',
    email: 'pete@example.com',
    textNumber: '5551112222',
    textCarrier: 'txt.att.net',
  });
  assert.deepEqual(parsed.preferences, [
    { name: 'Pete', darkMode: true, communicationMethod: 'both', defaultEntryPage: 'card' },
    { name: 'James L', darkMode: false, communicationMethod: 'email', defaultEntryPage: 'card' },
    { name: 'Mark T', darkMode: false, communicationMethod: 'text', defaultEntryPage: 'hole' },
    { name: 'Tiger', darkMode: false, communicationMethod: 'email', defaultEntryPage: 'card' },
  ]);
  assert.equal(parsed.subs.length, 1);
  assert.equal(parsed.subs[0].name, 'Tiger');
  assert.equal(Number.isNaN(parsed.subs[0].handicap), true);
});

test('parsePreferencesCsv parses columns and applies sheet defaults', () => {
  const csv = [
    'Name,Dark Mode,Communication Method,Default Hole Entry',
    'Pete,yes,both,hole',
    'Bob,no,text,scorecard',
    'Al,,,',
    'Sam,true,invalid,blank',
  ].join('\n');
  const entries = parsePreferencesCsv(csv);
  assert.equal(entries.length, 4);
  assert.deepEqual(entries[0], {
    name: 'Pete',
    darkMode: true,
    communicationMethod: 'both',
    defaultEntryPage: 'hole',
  });
  assert.deepEqual(entries[1], {
    name: 'Bob',
    darkMode: false,
    communicationMethod: 'text',
    defaultEntryPage: 'card',
  });
  assert.deepEqual(entries[2], {
    name: 'Al',
    darkMode: false,
    communicationMethod: 'email',
    defaultEntryPage: 'card',
  });
  // "true" is NOT "yes", so darkMode stays false; invalid/blank default safely
  assert.deepEqual(entries[3], {
    name: 'Sam',
    darkMode: false,
    communicationMethod: 'email',
    defaultEntryPage: 'card',
  });
});

test('findUserPreferenceEntry, resolveUserPreferences, and upsertPreferenceEntry handle switching users', () => {
  const initial = [
    {
      name: 'Pete',
      darkMode: true,
      communicationMethod: 'both' as const,
      defaultEntryPage: 'hole' as const,
    },
    {
      name: 'Bob',
      darkMode: false,
      communicationMethod: 'text' as const,
      defaultEntryPage: 'card' as const,
    },
  ];
  assert.equal(findUserPreferenceEntry(initial, '  pete ')?.name, 'Pete');
  assert.deepEqual(resolveUserPreferences(initial, 'Pete'), {
    darkMode: true,
    communicationMethod: 'both',
    defaultEntryPage: 'hole',
  });
  assert.deepEqual(resolveUserPreferences(initial, 'Bob'), {
    darkMode: false,
    communicationMethod: 'text',
    defaultEntryPage: 'card',
  });
  assert.deepEqual(resolveUserPreferences(initial, 'Unknown'), DEFAULT_USER_PREFERENCES);

  const updated = upsertPreferenceEntry(initial, {
    name: 'Bob',
    darkMode: true,
    communicationMethod: 'email',
    defaultEntryPage: 'hole',
  });
  assert.equal(updated.length, 2);
  assert.deepEqual(resolveUserPreferences(updated, 'Bob'), {
    darkMode: true,
    communicationMethod: 'email',
    defaultEntryPage: 'hole',
  });

  const appended = upsertPreferenceEntry(updated, {
    name: 'Dana',
    darkMode: false,
    communicationMethod: 'both',
    defaultEntryPage: 'card',
  });
  assert.equal(appended.length, 3);
  assert.deepEqual(resolveUserPreferences(appended, 'Dana'), {
    darkMode: false,
    communicationMethod: 'both',
    defaultEntryPage: 'card',
  });
});

test('normalizePreferenceUserKey trims, lowercases, and falls back when empty', () => {
  assert.equal(normalizePreferenceUserKey('  Pete '), 'pete');
  assert.equal(normalizePreferenceUserKey(''), '__default__');
  assert.equal(normalizePreferenceUserKey(null), '__default__');
});

test('getSavedPreferences and savePreferences isolate settings per user and default safely', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = createMockWindow();
  try {
    assert.deepEqual(getSavedPreferences('Pete'), DEFAULT_USER_PREFERENCES);

    const savedPete = savePreferences(
      { darkMode: true, defaultEntryPage: 'hole', communicationMethod: 'text' },
      'Pete'
    );
    assert.deepEqual(savedPete, {
      darkMode: true,
      defaultEntryPage: 'hole',
      communicationMethod: 'text',
    });

    const savedBob = savePreferences({ communicationMethod: 'both' }, 'Bob');
    assert.deepEqual(savedBob, {
      darkMode: false,
      defaultEntryPage: 'card',
      communicationMethod: 'both',
    });

    assert.deepEqual(getSavedPreferences('pete'), {
      darkMode: true,
      defaultEntryPage: 'hole',
      communicationMethod: 'text',
    });
    assert.deepEqual(getSavedPreferences('Bob'), {
      darkMode: false,
      defaultEntryPage: 'card',
      communicationMethod: 'both',
    });
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
