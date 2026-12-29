import test from 'node:test';
import assert from 'node:assert/strict';
import {
  doesPageRequireUser,
  getSafeFallbackPage,
  getSectionForPage,
  getVisiblePagesForSection,
  getVisibleSections,
  NAV_SECTIONS,
} from './navigation';

test('NAV_SECTIONS defines exactly Scoring, User, Info, and Admin with expected pages', () => {
  assert.deepEqual(
    NAV_SECTIONS.map((s) => s.id),
    ['scoring', 'user', 'info', 'admin']
  );

  assert.deepEqual(
    NAV_SECTIONS[0].pages.map((p) => p.id),
    ['match', 'card', 'hole', 'summary']
  );
  assert.deepEqual(
    NAV_SECTIONS[1].pages.map((p) => p.id),
    ['contacts', 'absence', 'preferences']
  );
  assert.deepEqual(
    NAV_SECTIONS[2].pages.map((p) => p.id),
    ['matchups', 'schedule', 'standings', 'handicaps']
  );
  assert.deepEqual(
    NAV_SECTIONS[3].pages.map((p) => p.id),
    ['admin']
  );
});

test('getVisibleSections hides Admin from non-admins and shows it for admins', () => {
  assert.deepEqual(
    getVisibleSections(false).map((s) => s.id),
    ['scoring', 'user', 'info']
  );
  assert.deepEqual(
    getVisibleSections(true).map((s) => s.id),
    ['scoring', 'user', 'info', 'admin']
  );
});

test('doesPageRequireUser gates Scoring, User, and Admin but leaves Info open', () => {
  assert.equal(doesPageRequireUser('match'), true);
  assert.equal(doesPageRequireUser('card'), true);
  assert.equal(doesPageRequireUser('hole'), true);
  assert.equal(doesPageRequireUser('summary'), true);
  assert.equal(doesPageRequireUser('contacts'), true);
  assert.equal(doesPageRequireUser('absence'), true);
  assert.equal(doesPageRequireUser('preferences'), true);
  assert.equal(doesPageRequireUser('admin'), true);

  assert.equal(doesPageRequireUser('matchups'), false);
  assert.equal(doesPageRequireUser('schedule'), false);
  assert.equal(doesPageRequireUser('standings'), false);
  assert.equal(doesPageRequireUser('handicaps'), false);
});

test('getSectionForPage resolves each page to its parent section', () => {
  assert.equal(getSectionForPage('hole').id, 'scoring');
  assert.equal(getSectionForPage('contacts').id, 'user');
  assert.equal(getSectionForPage('absence').id, 'user');
  assert.equal(getSectionForPage('preferences').id, 'user');
  assert.equal(getSectionForPage('matchups').id, 'info');
  assert.equal(getSectionForPage('schedule').id, 'info');
  assert.equal(getSectionForPage('standings').id, 'info');
  assert.equal(getSectionForPage('handicaps').id, 'info');
  assert.equal(getSectionForPage('admin').id, 'admin');
});

test('getSafeFallbackPage returns matchups when signed out and match when signed in', () => {
  assert.equal(getSafeFallbackPage(null), 'matchups');
  assert.equal(getSafeFallbackPage(''), 'matchups');
  assert.equal(getSafeFallbackPage('Pete'), 'match');
});

test('getVisiblePagesForSection limits Scoring to Match Setup before a user is selected', () => {
  assert.deepEqual(
    getVisiblePagesForSection('scoring', false).map((p) => p.id),
    ['match']
  );
  assert.deepEqual(
    getVisiblePagesForSection('scoring', true).map((p) => p.id),
    ['match', 'card', 'hole', 'summary']
  );
  assert.deepEqual(
    getVisiblePagesForSection('info', false).map((p) => p.id),
    ['matchups', 'schedule', 'standings', 'handicaps']
  );
});
