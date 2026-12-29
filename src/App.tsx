import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AbsencePage } from './components/AbsencePage';
import { AdminPage } from './components/AdminPage';
import { AdminPasswordDialog } from './components/AdminPasswordDialog';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ContactInfoPage } from './components/ContactInfoPage';
import { ExportDialog } from './components/ExportDialog';
import { HandicapsPage } from './components/HandicapsPage';
import { HoleEntryPage } from './components/HoleEntryPage';
import { LoginDialog } from './components/LoginDialog';
import { MatchSetupPage } from './components/MatchSetupPage';
import { MatchupsPage } from './components/MatchupsPage';
import { PreferencesPage } from './components/PreferencesPage';
import { SchedulePage } from './components/SchedulePage';
import { ScorecardPage } from './components/ScorecardPage';
import { StandingsPage } from './components/StandingsPage';
import { SummaryPage } from './components/SummaryPage';
import { TopNav } from './components/TopNav';
import {
  addRosterPlayerToSheet,
  addSubPlayerToSheet,
  CONFIG_CSV_URL,
  exportCompletedRounds,
  loadAdminWeekData,
  loadLeagueData,
  removeSubPlayerFromSheet,
  saveAdminPlayerScoreToSheet,
  saveAdminTeamPointsToSheet,
  saveContactInfoToSheet,
  saveCurrentWeekToSheet,
  saveDarkModeEnabledToSheet,
  savePlayerStatusToSheet,
  savePreferencesToSheet,
  saveWeekScheduleToSheet,
  sendWeeklyEmailToSheet,
  verifyAdminPassword,
} from './data/leagueData';
import type {
  AdminFeedback,
  AdminPlayerScoreEntry,
  AdminTeamPointsEntry,
  Course,
  PageId,
  PersistedLeagueState,
  Player,
  PlayerAttendanceStatus,
  PlayerHandicapEntry,
  PlayerStatusRecord,
  ScheduleMatchup,
  SlotKey,
  Team,
  TeamSide,
  TeamStanding,
  UserContactEntry,
  UserPreferenceEntry,
  UserRoleEntry,
  WeekSchedule,
} from './types/league';
import {
  applyRosterAddition,
  applySubAddition,
  applySubRemoval,
  applyTeamPointsToScoreEntries,
  applyWeekScheduleUpdate,
  findScheduledOpponentTeamName,
  getWeekScheduleEntry,
  mergeAdminScoreEntry,
  mergeAdminTeamPointsEntry,
  reconcileMatchSetupWithRoster,
  resolveCourseFromSchedule,
} from './utils/admin';
import {
  applyAbsentPlayersToMatchState,
  areAllPlayersNoShow,
  buildAbsentNameSet,
  buildExportPayload,
  buildNoShowExportPayload,
  findRosterTeamNameForPlayer,
  getLoginNames,
  isAdminUser,
  isPageAllowedForRole,
  resolveTeamActivePlayers,
  upsertPlayerStatusRecord,
} from './utils/scoring';
import {
  normalizeContactNameKey,
  upsertContactEntry,
} from './utils/contacts';
import {
  clearStoredAppCache,
  createDefaultState,
  createDefaultTeamSetup,
  createEmptyHoleScores,
  createEmptyScoresMap,
} from './utils/storage';
import {
  doesPageRequireUser,
  getSafeFallbackPage,
  getSectionById,
  getSectionForPage,
  type NavSectionId,
} from './utils/navigation';
import {
  DEFAULT_USER_PREFERENCES,
  normalizePreferenceUserKey,
  resolveUserPreferences,
  upsertPreferenceEntry,
  type UserPreferences,
} from './utils/preferences';
import { applyTheme, clearSavedTheme, type ThemeMode } from './utils/theme';

type ConfirmMode = 'all' | 'scores' | 'hole' | null;
type ExportMode = 'match' | 'noshow';

const FEEDBACK_AUTO_DISMISS_MS = 4000;

export default function App() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [subs, setSubs] = useState<Player[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [roles, setRoles] = useState<UserRoleEntry[]>([]);
  const [contacts, setContacts] = useState<UserContactEntry[]>([]);
  const [contactsSource, setContactsSource] = useState<'live' | 'unavailable'>('unavailable');
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [switchUserOpen, setSwitchUserOpen] = useState(false);
  const [pendingPage, setPendingPage] = useState<PageId | null>(null);
  const [userPreferences, setUserPreferences] = useState<UserPreferenceEntry[]>([]);
  const [preferencesSource, setPreferencesSource] = useState<'live' | 'unavailable'>('unavailable');
  const [isSavingPreferences, setIsSavingPreferences] = useState(false);
  const [preferencesFeedback, setPreferencesFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    clearSavedTheme();
    return 'light';
  });
  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    ...DEFAULT_USER_PREFERENCES,
  }));
  const userPreferencesRef = useRef<UserPreferenceEntry[]>([]);
  const preferencesRef = useRef<UserPreferences>({ ...DEFAULT_USER_PREFERENCES });
  const recentPreferenceMutationsRef = useRef<
    Map<string, { entry: UserPreferenceEntry; expiresAt: number }>
  >(new Map());
  const lastSectionPagesRef = useRef<Record<NavSectionId, PageId>>({
    scoring: 'match',
    user: 'contacts',
    info: 'matchups',
    admin: 'admin',
  });
  const [darkModeButtonEnabled, setDarkModeButtonEnabled] = useState(false);
  const [week, setWeek] = useState<number | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const applyPreferencesState = useCallback((next: UserPreferences) => {
    preferencesRef.current = next;
    setPreferences(next);
    setTheme(next.darkMode ? 'dark' : 'light');
  }, []);

  const handleUpdatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const current = preferencesRef.current;
      const next: UserPreferences = {
        darkMode:
          typeof patch.darkMode === 'boolean' ? patch.darkMode : current.darkMode,
        defaultEntryPage: patch.defaultEntryPage ?? current.defaultEntryPage,
        communicationMethod:
          patch.communicationMethod ?? current.communicationMethod,
      };
      applyPreferencesState(next);

      const userName = currentUserRef.current;
      if (!userName) {
        return;
      }

      const entry: UserPreferenceEntry = {
        name: userName,
        darkMode: next.darkMode,
        communicationMethod: next.communicationMethod,
        defaultEntryPage: next.defaultEntryPage,
      };
      const nextList = upsertPreferenceEntry(userPreferencesRef.current, entry);
      userPreferencesRef.current = nextList;
      setUserPreferences(nextList);
      recentPreferenceMutationsRef.current.set(
        normalizePreferenceUserKey(userName),
        { entry, expiresAt: Date.now() + 60_000 }
      );

      setIsSavingPreferences(true);
      setPreferencesFeedback(null);
      try {
        const result = await savePreferencesToSheet({
          name: userName,
          darkMode: next.darkMode,
          communicationMethod: next.communicationMethod,
          defaultEntryPage: next.defaultEntryPage,
        });
        if (result.ok) {
          setPreferencesFeedback({ ok: true, message: 'Saved' });
        } else {
          setPreferencesFeedback({
            ok: false,
            message: result.message || 'Could not save preferences to the sheet.',
          });
        }
      } finally {
        setIsSavingPreferences(false);
      }
    },
    [applyPreferencesState]
  );

  const handleSetTheme = useCallback(
    (next: ThemeMode) => {
      void handleUpdatePreferences({ darkMode: next === 'dark' });
    },
    [handleUpdatePreferences]
  );

  const handleToggleTheme = useCallback(() => {
    const nextDarkMode = !preferencesRef.current.darkMode;
    if (!currentUserRef.current) {
      setTheme(nextDarkMode ? 'dark' : 'light');
      preferencesRef.current = { ...preferencesRef.current, darkMode: nextDarkMode };
      setPreferences(preferencesRef.current);
      return;
    }
    void handleUpdatePreferences({ darkMode: nextDarkMode });
  }, [handleUpdatePreferences]);
  const [schedule, setSchedule] = useState<WeekSchedule[]>([]);
  const [scheduleSource, setScheduleSource] = useState<'live' | 'unavailable'>('unavailable');
  const [standings, setStandings] = useState<TeamStanding[]>([]);
  const [handicaps, setHandicaps] = useState<PlayerHandicapEntry[]>([]);
  const [pointsSource, setPointsSource] = useState<'live' | 'unavailable'>('unavailable');
  const [handicapsSource, setHandicapsSource] = useState<'live' | 'unavailable'>('unavailable');
  const [isWeekLoading, setIsWeekLoading] = useState<boolean>(Boolean(CONFIG_CSV_URL));
  const [playerStatuses, setPlayerStatuses] = useState<PlayerStatusRecord[]>([]);
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [statusSaveFeedback, setStatusSaveFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [state, setState] = useState<PersistedLeagueState>(() => {
    clearStoredAppCache();
    return createDefaultState();
  });
  const [updatingAttendanceSlots, setUpdatingAttendanceSlots] = useState<Set<string>>(
    () => new Set()
  );
  const [confirmMode, setConfirmMode] = useState<ConfirmMode>(null);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode>('match');
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const exportBannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (exportStatus && state.page !== 'summary' && exportBannerRef.current) {
      exportBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [exportStatus, state.page]);

  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const [isVerifyingAdmin, setIsVerifyingAdmin] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [isSavingWeek, setIsSavingWeek] = useState(false);
  const [isSavingDarkMode, setIsSavingDarkMode] = useState(false);
  const [isSavingPlayer, setIsSavingPlayer] = useState(false);
  const [isSavingSub, setIsSavingSub] = useState(false);
  const [isDeletingSub, setIsDeletingSub] = useState(false);
  const [adminWeekScores, setAdminWeekScores] = useState<AdminPlayerScoreEntry[]>([]);
  const [adminWeekTeamPoints, setAdminWeekTeamPoints] = useState<AdminTeamPointsEntry[]>([]);
  const [isLoadingWeekData, setIsLoadingWeekData] = useState(false);
  const [isSavingScore, setIsSavingScore] = useState(false);
  const [isSavingTeamPoints, setIsSavingTeamPoints] = useState(false);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [isSendingWeeklyEmail, setIsSendingWeeklyEmail] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<AdminFeedback | null>(null);

  const refreshSeqRef = useRef(0);
  const currentUserRef = useRef<string | null>(null);
  const playerStatusesRef = useRef<PlayerStatusRecord[]>([]);
  const recentSavesRef = useRef<
    Map<string, { record: PlayerStatusRecord; expiresAt: number }>
  >(new Map());
  const recentAdminWeekRef = useRef<{ week: number; expiresAt: number } | null>(null);
  const recentAdminDarkModeRef = useRef<{ enabled: boolean; expiresAt: number } | null>(null);
  const recentContactMutationsRef = useRef<
    Map<string, { entry: UserContactEntry; expiresAt: number }>
  >(new Map());
  const recentRosterMutationsRef = useRef<
    Array<{
      teamName: string;
      playerName: string;
      handicap: number;
      removePlayerNames: string[];
      expiresAt: number;
    }>
  >([]);
  const recentSubMutationsRef = useRef<
    Array<
      | {
          type: 'add';
          playerName: string;
          handicap: number;
          expiresAt: number;
        }
      | {
          type: 'remove';
          playerName: string;
          expiresAt: number;
        }
    >
  >([]);
  const autoCourseWeekRef = useRef<number | null>(null);
  const recentScheduleMutationsRef = useRef<
    Array<{
      week: number;
      date: string;
      course: string;
      matchups: ScheduleMatchup[];
      expiresAt: number;
    }>
  >([]);

  const refreshLeagueData = useCallback(
    async (options?: { preserveRecentSaves?: boolean }) => {
      const seq = ++refreshSeqRef.current;
      const preserveRecent = Boolean(options?.preserveRecentSaves);
      const now = Date.now();
      if (!preserveRecent) {
        recentSavesRef.current.clear();
        recentAdminWeekRef.current = null;
        recentAdminDarkModeRef.current = null;
        recentContactMutationsRef.current.clear();
        recentPreferenceMutationsRef.current.clear();
        recentRosterMutationsRef.current = [];
        recentSubMutationsRef.current = [];
        recentScheduleMutationsRef.current = [];
      } else {
        for (const [k, v] of recentSavesRef.current.entries()) {
          if (v.expiresAt <= now) {
            recentSavesRef.current.delete(k);
          }
        }
        for (const [k, v] of recentContactMutationsRef.current.entries()) {
          if (v.expiresAt <= now) {
            recentContactMutationsRef.current.delete(k);
          }
        }
        for (const [k, v] of recentPreferenceMutationsRef.current.entries()) {
          if (v.expiresAt <= now) {
            recentPreferenceMutationsRef.current.delete(k);
          }
        }
        if (recentAdminWeekRef.current && recentAdminWeekRef.current.expiresAt <= now) {
          recentAdminWeekRef.current = null;
        }
        if (recentAdminDarkModeRef.current && recentAdminDarkModeRef.current.expiresAt <= now) {
          recentAdminDarkModeRef.current = null;
        }
        recentRosterMutationsRef.current = recentRosterMutationsRef.current.filter(
          (item) => item.expiresAt > now
        );
        recentSubMutationsRef.current = recentSubMutationsRef.current.filter(
          (item) => item.expiresAt > now
        );
        recentScheduleMutationsRef.current = recentScheduleMutationsRef.current.filter(
          (item) => item.expiresAt > now
        );
      }

      if (CONFIG_CSV_URL) {
        setIsWeekLoading(true);
      }
      try {
        const loaded = await loadLeagueData();
        if (seq !== refreshSeqRef.current) return;

        let nextTeams = loaded.teams;
        if (preserveRecent && recentRosterMutationsRef.current.length > 0) {
          for (const mutation of recentRosterMutationsRef.current) {
            nextTeams = applyRosterAddition(
              nextTeams,
              mutation.teamName,
              mutation.playerName,
              mutation.handicap,
              mutation.removePlayerNames
            );
          }
        }

        let nextSubs = loaded.subs;
        if (preserveRecent && recentSubMutationsRef.current.length > 0) {
          for (const mutation of recentSubMutationsRef.current) {
            if (mutation.type === 'add') {
              nextSubs = applySubAddition(
                nextSubs,
                mutation.playerName,
                mutation.handicap
              );
            } else {
              nextSubs = applySubRemoval(nextSubs, mutation.playerName);
            }
          }
        }

        let nextSchedule = loaded.schedule;
        if (preserveRecent && recentScheduleMutationsRef.current.length > 0) {
          for (const mutation of recentScheduleMutationsRef.current) {
            nextSchedule = applyWeekScheduleUpdate(
              nextSchedule,
              mutation.week,
              mutation.matchups,
              mutation.date,
              mutation.course
            );
          }
        }

        const effectiveWeek =
          preserveRecent && recentAdminWeekRef.current
            ? recentAdminWeekRef.current.week
            : loaded.week;
        const effectiveDarkModeEnabled =
          preserveRecent && recentAdminDarkModeRef.current
            ? recentAdminDarkModeRef.current.enabled
            : loaded.darkModeEnabled;

        let nextContacts = loaded.contacts;
        if (preserveRecent && recentContactMutationsRef.current.size > 0) {
          for (const { entry } of recentContactMutationsRef.current.values()) {
            nextContacts = upsertContactEntry(nextContacts, entry);
          }
        }

        let nextPreferences = loaded.preferences;
        if (recentPreferenceMutationsRef.current.size > 0) {
          for (const { entry, expiresAt } of recentPreferenceMutationsRef.current.values()) {
            if (expiresAt > now) {
              nextPreferences = upsertPreferenceEntry(nextPreferences, entry);
            }
          }
        }
        userPreferencesRef.current = nextPreferences;

        setTeams(nextTeams);
        setSubs(nextSubs);
        setCourses(loaded.courses);
        setRoles(loaded.roles);
        setContacts(nextContacts);
        setContactsSource(loaded.contactsSource);
        setUserPreferences(nextPreferences);
        setPreferencesSource(loaded.preferencesSource);
        setSchedule(nextSchedule);
        setScheduleSource(loaded.scheduleSource);
        setStandings(loaded.standings);
        setHandicaps(loaded.handicaps);
        setPointsSource(loaded.pointsSource);
        setHandicapsSource(loaded.handicapsSource);
        setDarkModeButtonEnabled(effectiveDarkModeEnabled);
        setWeek((prev) => (effectiveWeek !== null ? effectiveWeek : prev));

        if (currentUserRef.current) {
          applyPreferencesState(
            resolveUserPreferences(nextPreferences, currentUserRef.current)
          );
        }

        if (currentUserRef.current && !isAdminUser(currentUserRef.current, loaded.roles)) {
          setIsAdminUnlocked(false);
          setAdminAuthOpen(false);
          setAdminFeedback(null);
          setAdminWeekScores([]);
          setAdminWeekTeamPoints([]);
          setState((prev) =>
            isPageAllowedForRole(prev.page, false)
              ? prev
              : { ...prev, page: getSafeFallbackPage(currentUserRef.current) }
          );
        }

        let nextStatuses: PlayerStatusRecord[];
        if (loaded.statusSource === 'live') {
          nextStatuses = loaded.playerStatuses;
          if (preserveRecent && recentSavesRef.current.size > 0) {
            const byKey = new Map<string, PlayerStatusRecord>();
            for (const rec of loaded.playerStatuses) {
              const wkKey = rec.week !== null ? String(rec.week) : 'current';
              byKey.set(`${wkKey}::${rec.playerName.toLowerCase()}`, rec);
            }
            for (const [saveKey, { record }] of recentSavesRef.current.entries()) {
              byKey.set(saveKey, record);
              if (record.week !== null && record.week === effectiveWeek) {
                byKey.delete(`current::${record.playerName.toLowerCase()}`);
              }
            }
            nextStatuses = Array.from(byKey.values());
          }
          playerStatusesRef.current = nextStatuses;
          setPlayerStatuses(nextStatuses);
        } else {
          nextStatuses = playerStatusesRef.current;
          if (preserveRecent && recentSavesRef.current.size > 0) {
            for (const { record } of recentSavesRef.current.values()) {
              nextStatuses = upsertPlayerStatusRecord(nextStatuses, record, effectiveWeek);
            }
            playerStatusesRef.current = nextStatuses;
            setPlayerStatuses(nextStatuses);
          }
        }

        const effectiveAbsentSet = buildAbsentNameSet(nextStatuses, effectiveWeek);
        const scheduledEntry = getWeekScheduleEntry(nextSchedule, effectiveWeek);
        const scheduledCourse = scheduledEntry
          ? resolveCourseFromSchedule(scheduledEntry.course, loaded.courses)
          : null;

        setState((prev) => {
          const reconciled = reconcileMatchSetupWithRoster(
            prev.teamA,
            prev.teamB,
            nextTeams,
            nextSubs,
            prev.scores
          );
          let nextTeamA = reconciled.teamA;
          let nextTeamB = reconciled.teamB;
          let nextScores = reconciled.scores;
          let changed = reconciled.changed;

          if (effectiveAbsentSet.size > 0) {
            const synced = applyAbsentPlayersToMatchState(
              nextTeamA,
              nextTeamB,
              nextTeams,
              effectiveAbsentSet,
              nextScores
            );
            if (synced.changed) {
              nextTeamA = synced.teamA;
              nextTeamB = synced.teamB;
              nextScores = synced.scores;
              changed = true;
            }
          }

          const hasEnteredScores = Object.values(nextScores).some((arr) =>
            arr.some((v) => v !== null)
          );

          if (effectiveWeek !== null && scheduledEntry && !hasEnteredScores) {
            if (!nextTeamA.teamName && nextTeamB.teamName) {
              nextTeamB = createDefaultTeamSetup('');
              changed = true;
            } else if (nextTeamA.teamName && scheduledEntry.matchups.length > 0) {
              const expectedOpponent =
                findScheduledOpponentTeamName(
                  nextSchedule,
                  effectiveWeek,
                  nextTeamA.teamName,
                  nextTeams
                ) ?? '';
              if (nextTeamB.teamName !== expectedOpponent) {
                nextTeamB = createDefaultTeamSetup(expectedOpponent);
                if (expectedOpponent && effectiveAbsentSet.size > 0) {
                  const synced = applyAbsentPlayersToMatchState(
                    nextTeamA,
                    nextTeamB,
                    nextTeams,
                    effectiveAbsentSet,
                    nextScores
                  );
                  nextTeamB = synced.teamB;
                  nextScores = synced.scores;
                }
                changed = true;
              }
            }
          }

          let nextCourseId = prev.courseId;
          if (scheduledCourse && effectiveWeek !== null) {
            const hasValidCourse =
              Boolean(prev.courseId) &&
              loaded.courses.some((c) => c.id === prev.courseId);
            if (
              !hasValidCourse ||
              (autoCourseWeekRef.current !== effectiveWeek && !hasEnteredScores)
            ) {
              if (nextCourseId !== scheduledCourse.id) {
                nextCourseId = scheduledCourse.id;
                changed = true;
              }
              autoCourseWeekRef.current = effectiveWeek;
            }
          }

          if (!changed) return prev;
          return {
            ...prev,
            courseId: nextCourseId,
            teamA: nextTeamA,
            teamB: nextTeamB,
            scores: nextScores,
          };
        });
      } finally {
        if (seq === refreshSeqRef.current) {
          setIsWeekLoading(false);
        }
      }
    },
    []
  );

  // Load live Google Sheets data on every new visit
  useEffect(() => {
    void refreshLeagueData();
    return () => {
      refreshSeqRef.current += 1;
    };
  }, [refreshLeagueData]);

  // Auto-dismiss green success banners after a few seconds
  useEffect(() => {
    if (!exportStatus?.ok) return;
    const timer = window.setTimeout(() => {
      setExportStatus(null);
    }, FEEDBACK_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [exportStatus]);

  useEffect(() => {
    if (!statusSaveFeedback?.ok) return;
    const timer = window.setTimeout(() => {
      setStatusSaveFeedback(null);
    }, FEEDBACK_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [statusSaveFeedback]);

  useEffect(() => {
    if (!adminFeedback?.ok) return;
    const timer = window.setTimeout(() => {
      setAdminFeedback(null);
    }, FEEDBACK_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [adminFeedback]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === state.courseId) ?? null,
    [courses, state.courseId]
  );

  const teamAInfo = useMemo(
    () => teams.find((t) => t.name === state.teamA.teamName) ?? null,
    [teams, state.teamA.teamName]
  );

  const teamBInfo = useMemo(
    () => teams.find((t) => t.name === state.teamB.teamName) ?? null,
    [teams, state.teamB.teamName]
  );

  const teamAPlayers = useMemo(
    () => resolveTeamActivePlayers('A', state.teamA, teams, subs),
    [state.teamA, teams, subs]
  );

  const teamBPlayers = useMemo(
    () => resolveTeamActivePlayers('B', state.teamB, teams, subs),
    [state.teamB, teams, subs]
  );

  const activePlayers = useMemo(
    () => [...teamAPlayers, ...teamBPlayers],
    [teamAPlayers, teamBPlayers]
  );

  const loginNames = useMemo(
    () => getLoginNames(teams, subs, roles),
    [teams, subs, roles]
  );

  const isCurrentUserAdmin = useMemo(
    () => isAdminUser(currentUser, roles),
    [currentUser, roles]
  );

  const allPlayersNoShow = useMemo(
    () => areAllPlayersNoShow(state.teamA, state.teamB, teams),
    [state.teamA, state.teamB, teams]
  );

  const statusesForCurrentWeek = useMemo(
    () =>
      playerStatuses.filter(
        (s) => s.week === null || (week !== null && s.week === week)
      ),
    [playerStatuses, week]
  );

  const absentNames = useMemo(
    () => buildAbsentNameSet(playerStatuses, week),
    [playerStatuses, week]
  );

  const handleSavePlayerStatus = async (
    targetWeek: number,
    playerName: string,
    role: 'player' | 'sub',
    teamName: string,
    status: PlayerAttendanceStatus
  ): Promise<boolean> => {
    setIsSavingStatus(true);
    setStatusSaveFeedback(null);
    const updatedAt = new Date().toISOString();
    try {
      const result = await savePlayerStatusToSheet({
        action: 'setPlayerStatus',
        week: targetWeek,
        playerName,
        role,
        teamName,
        status,
        updatedAt,
      });
      if (result.ok) {
        const lowerTarget = playerName.trim().toLowerCase();
        const newRecord: PlayerStatusRecord = {
          week: targetWeek,
          playerName,
          role,
          teamName,
          status,
          updatedAt,
        };
        recentSavesRef.current.set(`${targetWeek}::${lowerTarget}`, {
          record: newRecord,
          expiresAt: Date.now() + 90_000,
        });

        const nextStatuses = upsertPlayerStatusRecord(
          playerStatusesRef.current,
          newRecord,
          week
        );
        playerStatusesRef.current = nextStatuses;
        setPlayerStatuses(nextStatuses);

        if (week !== null && targetWeek === week) {
          setState((prev) => {
            if (status === 'absent') {
              const synced = applyAbsentPlayersToMatchState(
                prev.teamA,
                prev.teamB,
                teams,
                new Set([lowerTarget]),
                prev.scores
              );
              if (!synced.changed) return prev;
              return {
                ...prev,
                teamA: synced.teamA,
                teamB: synced.teamB,
                scores: synced.scores,
              };
            }

            // When marked back to Playing, uncheck No-Show on matching slots that have no substitute
            let nextScores = prev.scores;
            let changed = false;
            const clearSide = (side: TeamSide, setup: typeof prev.teamA) => {
              const team = teams.find((t) => t.name === setup.teamName);
              if (!team) return setup;
              const nextSlots: [typeof setup.slots[0], typeof setup.slots[1]] = [
                { ...setup.slots[0] },
                { ...setup.slots[1] },
              ];
              let sideChanged = false;
              ([0, 1] as const).forEach((slotIdx) => {
                if (
                  team.players[slotIdx]?.name.toLowerCase() === lowerTarget &&
                  nextSlots[slotIdx].isNoShow &&
                  !nextSlots[slotIdx].subName
                ) {
                  nextSlots[slotIdx] = { isNoShow: false, subName: null };
                  const slotKey = `${side}${slotIdx}` as SlotKey;
                  if (nextScores === prev.scores) nextScores = { ...prev.scores };
                  nextScores[slotKey] = createEmptyHoleScores();
                  sideChanged = true;
                  changed = true;
                }
              });
              return sideChanged ? { ...setup, slots: nextSlots } : setup;
            };

            const nextTeamA = clearSide('A', prev.teamA);
            const nextTeamB = clearSide('B', prev.teamB);
            return changed
              ? { ...prev, teamA: nextTeamA, teamB: nextTeamB, scores: nextScores }
              : prev;
          });
        }

        setStatusSaveFeedback({ ok: result.ok, message: result.message });
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      } else {
        setStatusSaveFeedback({ ok: result.ok, message: result.message });
        return false;
      }
    } finally {
      setIsSavingStatus(false);
    }
  };

  const handleSaveContactInfo = useCallback(
    async (input: {
      name: string;
      email: string;
      textNumber: string;
      textCarrier: string;
    }): Promise<{ ok: boolean; message: string }> => {
      setIsSavingContact(true);
      try {
        const result = await saveContactInfoToSheet(input);
        if (result.ok) {
          const updatedEntry: UserContactEntry = {
            name: input.name,
            email: input.email,
            textNumber: input.textNumber,
            textCarrier: input.textCarrier,
          };
          recentContactMutationsRef.current.set(
            normalizeContactNameKey(input.name),
            {
              entry: updatedEntry,
              expiresAt: Date.now() + 90_000,
            }
          );
          setContacts((prev) => upsertContactEntry(prev, updatedEntry));
        }
        return { ok: result.ok, message: result.message };
      } finally {
        setIsSavingContact(false);
      }
    },
    []
  );

  const handleLoginSubmit = (userName: string) => {
    currentUserRef.current = userName;
    setCurrentUser(userName);
    setPreferencesFeedback(null);
    applyPreferencesState(
      resolveUserPreferences(userPreferencesRef.current, userName)
    );
    setSwitchUserOpen(false);
    const targetPendingPage = pendingPage;
    setPendingPage(null);

    const nextIsAdmin = isAdminUser(userName, roles);
    if (!nextIsAdmin) {
      setIsAdminUnlocked(false);
      setAdminAuthOpen(false);
      setAdminAuthError(null);
      setAdminFeedback(null);
      setAdminWeekScores([]);
      setAdminWeekTeamPoints([]);
    }

    const playerTeamName = findRosterTeamNameForPlayer(userName, teams);
    const targetTeamName = playerTeamName ?? '';
    const shouldUpdateTeams =
      state.teamA.teamName !== targetTeamName ||
      (targetTeamName === '' && state.teamB.teamName !== '');

    const nextTeamA = shouldUpdateTeams
      ? targetTeamName
        ? buildInitialTeamSetup(targetTeamName)
        : createDefaultTeamSetup('')
      : null;
    const scheduledOpponentName =
      shouldUpdateTeams && targetTeamName
        ? findScheduledOpponentTeamName(schedule, week, targetTeamName, teams)
        : null;
    const nextTeamB = shouldUpdateTeams
      ? scheduledOpponentName
        ? buildInitialTeamSetup(scheduledOpponentName)
        : createDefaultTeamSetup('')
      : null;

    setState((prev) => {
      const requestedPage = targetPendingPage ?? prev.page;
      const nextPage = !isPageAllowedForRole(requestedPage, nextIsAdmin)
        ? getSafeFallbackPage(userName)
        : requestedPage;
      lastSectionPagesRef.current[getSectionForPage(nextPage).id] = nextPage;
      if (shouldUpdateTeams && nextTeamA && nextTeamB) {
        return {
          ...prev,
          page: nextPage,
          teamA: nextTeamA,
          teamB: nextTeamB,
          scores: {
            ...prev.scores,
            A0: createEmptyHoleScores(),
            A1: createEmptyHoleScores(),
            B0: createEmptyHoleScores(),
            B1: createEmptyHoleScores(),
          },
        };
      }
      if (nextPage !== prev.page) {
        return { ...prev, page: nextPage };
      }
      return prev;
    });
  };

  const handleNavigate = (page: PageId) => {
    if (!isPageAllowedForRole(page, isCurrentUserAdmin)) {
      return;
    }
    if (doesPageRequireUser(page) && !currentUser) {
      setPendingPage(page);
      setSwitchUserOpen(true);
      return;
    }
    setExportStatus(null);
    if (page !== 'absence') {
      setStatusSaveFeedback(null);
    }
    if (page !== 'admin') {
      setAdminFeedback(null);
      setIsAdminUnlocked(false);
      setAdminWeekScores([]);
      setAdminWeekTeamPoints([]);
    }
    if (page === 'admin') {
      if (state.page === 'admin' && isAdminUnlocked) {
        return;
      }
      setIsAdminUnlocked(false);
      setAdminAuthError(null);
      setAdminAuthOpen(true);
      return;
    }
    lastSectionPagesRef.current[getSectionForPage(page).id] = page;
    setState((prev) => ({ ...prev, page }));
  };

  const handleSelectSection = (sectionId: NavSectionId) => {
    const activeSection = getSectionForPage(state.page);
    if (sectionId === activeSection.id && sectionId !== 'admin') {
      return;
    }
    const section = getSectionById(sectionId);
    const targetPage =
      sectionId === 'admin'
        ? 'admin'
        : lastSectionPagesRef.current[sectionId] || section.defaultPage;
    handleNavigate(targetPage);
  };

  const handleAdminAuthSubmit = async (password: string) => {
    setIsVerifyingAdmin(true);
    setAdminAuthError(null);
    try {
      const result = await verifyAdminPassword(password);
      if (result.ok) {
        setIsAdminUnlocked(true);
        setAdminAuthOpen(false);
        setAdminFeedback(null);
        lastSectionPagesRef.current.admin = 'admin';
        setState((prev) => ({ ...prev, page: 'admin' }));
      } else {
        setAdminAuthError(result.message || 'Incorrect admin password.');
      }
    } finally {
      setIsVerifyingAdmin(false);
    }
  };

  const handleLockAdmin = () => {
    setIsAdminUnlocked(false);
    setAdminFeedback(null);
    setAdminWeekScores([]);
    setAdminWeekTeamPoints([]);
    setState((prev) => ({
      ...prev,
      page:
        prev.page === 'admin'
          ? getSafeFallbackPage(currentUserRef.current)
          : prev.page,
    }));
  };

  const handleAdminUpdateWeek = async (nextWeek: number): Promise<boolean> => {
    setIsSavingWeek(true);
    setAdminFeedback(null);
    try {
      const result = await saveCurrentWeekToSheet(nextWeek);
      setAdminFeedback({
        section: 'week',
        ok: result.ok,
        message: result.message,
      });
      if (result.ok) {
        recentAdminWeekRef.current = {
          week: nextWeek,
          expiresAt: Date.now() + 90_000,
        };
        setWeek(nextWeek);
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      }
      return false;
    } finally {
      setIsSavingWeek(false);
    }
  };

  const handleAdminUpdateDarkMode = async (enabled: boolean): Promise<boolean> => {
    setIsSavingDarkMode(true);
    setAdminFeedback(null);
    try {
      const result = await saveDarkModeEnabledToSheet(enabled);
      setAdminFeedback({
        section: 'darkMode',
        ok: result.ok,
        message: result.message,
      });
      if (result.ok) {
        recentAdminDarkModeRef.current = {
          enabled,
          expiresAt: Date.now() + 90_000,
        };
        setDarkModeButtonEnabled(enabled);
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      }
      return false;
    } finally {
      setIsSavingDarkMode(false);
    }
  };

  const handleAdminAddPlayer = async (
    teamName: string,
    playerName: string,
    handicap: number,
    removePlayerNames: string[] = []
  ): Promise<boolean> => {
    setIsSavingPlayer(true);
    setAdminFeedback(null);
    try {
      const result = await addRosterPlayerToSheet({
        teamName,
        playerName,
        handicap,
        ...(removePlayerNames.length > 0 ? { removePlayerNames } : {}),
      });
      setAdminFeedback({
        section: 'players',
        ok: result.ok,
        message: result.message,
      });
      if (result.ok) {
        recentRosterMutationsRef.current.push({
          teamName,
          playerName,
          handicap,
          removePlayerNames,
          expiresAt: Date.now() + 90_000,
        });
        setTeams((prev) =>
          applyRosterAddition(
            prev,
            teamName,
            playerName,
            handicap,
            removePlayerNames
          )
        );
        // Reset match selections & scores so the rest of the app refreshes cleanly with the new roster
        setState((prev) => ({
          ...createDefaultState(),
          page: prev.page,
        }));
        setExportStatus(null);
        setStatusSaveFeedback(null);
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      }
      return false;
    } finally {
      setIsSavingPlayer(false);
    }
  };

  const handleAdminAddSub = async (
    playerName: string,
    handicap: number
  ): Promise<boolean> => {
    setIsSavingSub(true);
    setAdminFeedback(null);
    try {
      const result = await addSubPlayerToSheet({
        playerName,
        handicap,
      });
      setAdminFeedback({
        section: 'subs',
        ok: result.ok,
        message: result.message,
      });
      if (result.ok) {
        recentSubMutationsRef.current.push({
          type: 'add',
          playerName,
          handicap,
          expiresAt: Date.now() + 90_000,
        });
        setSubs((prev) => applySubAddition(prev, playerName, handicap));
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      }
      return false;
    } finally {
      setIsSavingSub(false);
    }
  };

  const handleAdminDeleteSub = async (playerName: string): Promise<boolean> => {
    setIsDeletingSub(true);
    setAdminFeedback(null);
    try {
      const result = await removeSubPlayerFromSheet(playerName);
      setAdminFeedback({
        section: 'subs',
        ok: result.ok,
        message: result.message,
      });
      if (result.ok) {
        recentSubMutationsRef.current.push({
          type: 'remove',
          playerName,
          expiresAt: Date.now() + 90_000,
        });
        setSubs((prev) => applySubRemoval(prev, playerName));
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      }
      return false;
    } finally {
      setIsDeletingSub(false);
    }
  };

  const handleAdminLoadWeekData = async (targetWeek: number): Promise<boolean> => {
    setIsLoadingWeekData(true);
    setAdminFeedback(null);
    try {
      const result = await loadAdminWeekData(targetWeek);
      if (!result.ok) {
        setAdminFeedback({
          section: 'scores',
          ok: false,
          message: result.message || `Failed to load Week ${targetWeek} data.`,
        });
        return false;
      }
      setAdminWeekScores((prev) => {
        let next = prev.filter((item) => item.week !== targetWeek);
        for (const entry of result.playerScores) {
          next = mergeAdminScoreEntry(next, entry);
        }
        return next;
      });
      setAdminWeekTeamPoints((prev) => {
        let next = prev.filter((item) => item.week !== targetWeek);
        for (const entry of result.teamPoints) {
          next = mergeAdminTeamPointsEntry(next, entry);
        }
        return next;
      });
      setAdminFeedback({
        section: 'scores',
        ok: true,
        message: `Loaded Week ${targetWeek}: ${result.playerScores.length} player score${result.playerScores.length === 1 ? '' : 's'} and ${result.teamPoints.length} team point record${result.teamPoints.length === 1 ? '' : 's'}.`,
      });
      return true;
    } finally {
      setIsLoadingWeekData(false);
    }
  };

  const handleAdminSavePlayerScore = async (
    targetWeek: number,
    teamName: string,
    playerName: string,
    adjGrossTotal: number
  ): Promise<boolean> => {
    setIsSavingScore(true);
    setAdminFeedback(null);
    try {
      const result = await saveAdminPlayerScoreToSheet({
        week: targetWeek,
        teamName,
        playerName,
        adjGrossTotal,
      });
      setAdminFeedback({
        section: 'scores',
        ok: result.ok,
        message: result.message,
      });
      if (result.ok) {
        setAdminWeekScores((prev) =>
          mergeAdminScoreEntry(prev, {
            week: targetWeek,
            teamName,
            playerName,
            adjGrossTotal,
            totalPoints: null,
            teamPoints: null,
          })
        );
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      }
      return false;
    } finally {
      setIsSavingScore(false);
    }
  };

  const handleAdminSaveTeamPoints = async (
    targetWeek: number,
    teamName: string,
    teamPoints: number,
    totalPoints: number
  ): Promise<boolean> => {
    setIsSavingTeamPoints(true);
    setAdminFeedback(null);
    try {
      const result = await saveAdminTeamPointsToSheet({
        week: targetWeek,
        teamName,
        teamPoints,
        totalPoints,
      });
      setAdminFeedback({
        section: 'scores',
        ok: result.ok,
        message: result.message,
      });
      if (result.ok) {
        setAdminWeekTeamPoints((prev) =>
          mergeAdminTeamPointsEntry(prev, {
            week: targetWeek,
            teamName,
            teamPoints,
            totalPoints,
          })
        );
        setAdminWeekScores((prev) =>
          applyTeamPointsToScoreEntries(
            prev,
            targetWeek,
            teamName,
            teamPoints,
            totalPoints
          )
        );
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      }
      return false;
    } finally {
      setIsSavingTeamPoints(false);
    }
  };

  const handleAdminSaveWeekSchedule = async (
    targetWeek: number,
    matchups: ScheduleMatchup[],
    options: { date: string; course: string }
  ): Promise<boolean> => {
    setIsSavingSchedule(true);
    setAdminFeedback(null);
    try {
      const result = await saveWeekScheduleToSheet(targetWeek, matchups, options);
      setAdminFeedback({
        section: 'schedule',
        ok: result.ok,
        message: result.message,
      });
      if (result.ok) {
        recentScheduleMutationsRef.current.push({
          week: targetWeek,
          date: options.date,
          course: options.course,
          matchups,
          expiresAt: Date.now() + 90_000,
        });
        setSchedule((prev) =>
          applyWeekScheduleUpdate(
            prev,
            targetWeek,
            matchups,
            options.date,
            options.course
          )
        );
        if (targetWeek === week) {
          autoCourseWeekRef.current = null;
        }
        await refreshLeagueData({ preserveRecentSaves: true });
        return true;
      }
      return false;
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleAdminSendWeeklyEmail = async (): Promise<boolean> => {
    setIsSendingWeeklyEmail(true);
    setAdminFeedback(null);
    try {
      const result = await sendWeeklyEmailToSheet(week);
      setAdminFeedback({
        section: 'email',
        ok: result.ok,
        message: result.message,
      });
      return result.ok;
    } finally {
      setIsSendingWeeklyEmail(false);
    }
  };

  // Course Change: wipe all entered hole scores and reset active hole to Hole 1 (index 0)
  const handleCourseChange = (courseId: string) => {
    autoCourseWeekRef.current = week;
    setState((prev) => ({
      ...prev,
      courseId,
      scores: createEmptyScoresMap(),
      activeHole: 0,
    }));
  };

  const buildInitialTeamSetup = (pickedTeamName: string) => {
    const pickedTeam = teams.find((t) => t.name === pickedTeamName) ?? null;
    const setup = createDefaultTeamSetup(pickedTeamName);
    if (pickedTeam) {
      setup.slots[0].isNoShow = pickedTeam.players[0]
        ? absentNames.has(pickedTeam.players[0].name.toLowerCase())
        : true;
      setup.slots[1].isNoShow = pickedTeam.players[1]
        ? absentNames.has(pickedTeam.players[1].name.toLowerCase())
        : true;
    }
    return setup;
  };

  // Team Change: only Team A is user-selectable. Selecting Team A automatically
  // assigns its scheduled opponent to Team B (or clears Team B if unscheduled/cleared)
  // and wipes all hole scores for both teams.
  const handleTeamChange = (side: TeamSide, teamName: string) => {
    if (side !== 'A') return;
    const initialSetup = buildInitialTeamSetup(teamName);
    const scheduledOpponentName = teamName
      ? findScheduledOpponentTeamName(schedule, week, teamName, teams)
      : null;
    const opponentSetup = scheduledOpponentName
      ? buildInitialTeamSetup(scheduledOpponentName)
      : createDefaultTeamSetup('');

    setState((prev) => ({
      ...prev,
      teamA: initialSetup,
      teamB: opponentSetup,
      scores: {
        ...prev.scores,
        A0: createEmptyHoleScores(),
        A1: createEmptyHoleScores(),
        B0: createEmptyHoleScores(),
        B1: createEmptyHoleScores(),
      },
    }));
  };

  // Individual Player/Sub Attendance Change: wipe hole scores ONLY for that slot.
  // When unchecking No-Show, also remove any active absent status for that player and refresh the app.
  const handleSlotAttendanceChange = async (
    side: TeamSide,
    slotIndex: 0 | 1,
    isNoShow: boolean
  ) => {
    const slotKey = `${side}${slotIndex}` as SlotKey;
    const selectedTeamName = side === 'A' ? state.teamA.teamName : state.teamB.teamName;
    const targetTeam = teams.find((t) => t.name === selectedTeamName) ?? null;
    const regularPlayer = targetTeam?.players[slotIndex] ?? null;

    setState((prev) => {
      const targetSide = side === 'A' ? prev.teamA : prev.teamB;
      const updatedSlots: [
        { isNoShow: boolean; subName: string | null },
        { isNoShow: boolean; subName: string | null },
      ] = [
        { ...targetSide.slots[0] },
        { ...targetSide.slots[1] },
      ];
      updatedSlots[slotIndex] = {
        isNoShow,
        subName: isNoShow ? targetSide.slots[slotIndex].subName : null,
      };
      return {
        ...prev,
        [side === 'A' ? 'teamA' : 'teamB']: {
          ...targetSide,
          slots: updatedSlots,
        },
        scores: {
          ...prev.scores,
          [slotKey]: createEmptyHoleScores(),
        },
      };
    });

    if (isNoShow) {
      return;
    }

    setUpdatingAttendanceSlots((prev) => {
      const next = new Set(prev);
      next.add(slotKey);
      return next;
    });

    try {
      const lowerName = regularPlayer?.name.trim().toLowerCase() ?? '';
      const wasAbsent = Boolean(lowerName && absentNames.has(lowerName));

      if (regularPlayer && targetTeam && wasAbsent) {
        const updatedAt = new Date().toISOString();
        const wkKey = week !== null ? String(week) : 'current';
        const saveKey = `${wkKey}::${lowerName}`;
        const newRecord: PlayerStatusRecord = {
          week,
          playerName: regularPlayer.name,
          role: 'player',
          teamName: targetTeam.name,
          status: 'present',
          updatedAt,
        };

        recentSavesRef.current.set(saveKey, {
          record: newRecord,
          expiresAt: Date.now() + 90_000,
        });
        const nextStatuses = upsertPlayerStatusRecord(
          playerStatusesRef.current,
          newRecord,
          week
        );
        playerStatusesRef.current = nextStatuses;
        setPlayerStatuses(nextStatuses);

        const result = await savePlayerStatusToSheet({
          action: 'setPlayerStatus',
          week,
          playerName: regularPlayer.name,
          role: 'player',
          teamName: targetTeam.name,
          status: 'present',
          updatedAt,
        });
        if (!result.ok) {
          recentSavesRef.current.delete(saveKey);
          setExportStatus({ ok: false, message: result.message });
        }
      }

      await refreshLeagueData({ preserveRecentSaves: true });
    } finally {
      setUpdatingAttendanceSlots((prev) => {
        const next = new Set(prev);
        next.delete(slotKey);
        return next;
      });
    }
  };

  // Individual Sub Change: wipe hole scores ONLY for that slot
  const handleSlotSubChange = (
    side: TeamSide,
    slotIndex: 0 | 1,
    subName: string | null
  ) => {
    const slotKey = `${side}${slotIndex}` as SlotKey;
    setState((prev) => {
      const targetTeam = side === 'A' ? prev.teamA : prev.teamB;
      const updatedSlots: [
        { isNoShow: boolean; subName: string | null },
        { isNoShow: boolean; subName: string | null },
      ] = [
        { ...targetTeam.slots[0] },
        { ...targetTeam.slots[1] },
      ];
      updatedSlots[slotIndex] = {
        ...updatedSlots[slotIndex],
        subName,
      };
      return {
        ...prev,
        [side === 'A' ? 'teamA' : 'teamB']: {
          ...targetTeam,
          slots: updatedSlots,
        },
        scores: {
          ...prev.scores,
          [slotKey]: createEmptyHoleScores(),
        },
      };
    });
  };

  const handleScoreChange = (
    slotKey: SlotKey,
    holeIndex: number,
    gross: number | null
  ) => {
    setState((prev) => {
      const nextArr = [...prev.scores[slotKey]];
      nextArr[holeIndex] = gross;
      return {
        ...prev,
        scores: {
          ...prev.scores,
          [slotKey]: nextArr,
        },
      };
    });
  };

  const handleConfirmClear = () => {
    if (confirmMode === 'all') {
      autoCourseWeekRef.current = null;
      setState((prev) => ({
        ...createDefaultState(),
        page: prev.page,
      }));
      void refreshLeagueData();
    } else if (confirmMode === 'scores') {
      setState((prev) => ({
        ...prev,
        scores: createEmptyScoresMap(),
        activeHole: 0,
      }));
    } else if (confirmMode === 'hole') {
      setState((prev) => {
        const holeIdx = prev.activeHole;
        const clearHoleSlot = (arr: (number | null)[]) =>
          arr.map((val, idx) => (idx === holeIdx ? null : val));
        return {
          ...prev,
          scores: {
            A0: clearHoleSlot(prev.scores.A0),
            A1: clearHoleSlot(prev.scores.A1),
            B0: clearHoleSlot(prev.scores.B0),
            B1: clearHoleSlot(prev.scores.B1),
          },
        };
      });
    }
    setExportStatus(null);
    setConfirmMode(null);
  };

  const handleOpenExportDialog = () => {
    if (!selectedCourse || !currentUser) return;
    setExportStatus(null);
    setExportMode('match');
    setExportDialogOpen(true);
  };

  const handleOpenNoShowExportDialog = () => {
    if (!allPlayersNoShow || !teamAInfo || !teamBInfo || !currentUser) return;
    setExportStatus(null);
    setExportMode('noshow');
    setExportDialogOpen(true);
  };

  const handleConfirmExport = async () => {
    const activeSubmitter = (currentUser ?? '').trim();
    if (!activeSubmitter) return;
    if (exportMode === 'noshow') {
      if (!teamAInfo || !teamBInfo) return;
    } else if (!selectedCourse) {
      return;
    }

    setIsExporting(true);
    setExportStatus(null);
    try {
      const payload =
        exportMode === 'noshow' && teamAInfo && teamBInfo
          ? buildNoShowExportPayload(
              week,
              selectedCourse,
              teamAInfo,
              teamBInfo,
              activeSubmitter
            )
          : buildExportPayload(
              week,
              selectedCourse!,
              teamAPlayers,
              teamBPlayers,
              state.scores,
              activeSubmitter,
              teamAInfo?.name,
              teamBInfo?.name
            );
      const result = await exportCompletedRounds(payload);
      setExportStatus({ ok: result.ok, message: result.message });
      setExportDialogOpen(false);
      if (result.ok) {
        await refreshLeagueData({ preserveRecentSaves: true });
      }
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="app-shell">
      <TopNav
        activePage={state.page}
        previewSection={
          switchUserOpen &&
          pendingPage &&
          getSectionForPage(pendingPage).id === 'scoring' &&
          !currentUser
            ? 'scoring'
            : null
        }
        isAdmin={isCurrentUserAdmin}
        currentUser={currentUser}
        theme={theme}
        showThemeToggle={darkModeButtonEnabled}
        onToggleTheme={handleToggleTheme}
        onSelectSection={handleSelectSection}
        onNavigate={handleNavigate}
        onSwitchUser={() => {
          setPendingPage(null);
          setSwitchUserOpen(true);
        }}
      />

      <main className="app-main">
        {exportStatus && state.page !== 'summary' && (
          <div
            ref={exportBannerRef}
            role={exportStatus.ok ? 'status' : 'alert'}
            className={`export-banner ${
              exportStatus.ok ? 'export-banner-ok' : 'export-banner-err'
            }`}
          >
            <span>{exportStatus.message}</span>
            <button
              type="button"
              className="export-banner-close"
              aria-label="Dismiss export notice"
              onClick={() => setExportStatus(null)}
            >
              ×
            </button>
          </div>
        )}

        {state.page === 'match' && (
          <MatchSetupPage
            week={week}
            scheduledDate={getWeekScheduleEntry(schedule, week)?.date ?? null}
            isWeekLoading={isWeekLoading}
            courses={courses}
            selectedCourse={selectedCourse}
            teams={teams}
            subs={subs}
            absentNames={absentNames}
            teamA={state.teamA}
            teamB={state.teamB}
            updatingSlots={updatingAttendanceSlots}
            showNoShowExport={allPlayersNoShow}
            isExporting={isExporting}
            onCourseChange={handleCourseChange}
            onTeamChange={handleTeamChange}
            onSlotAttendanceChange={handleSlotAttendanceChange}
            onSlotSubChange={handleSlotSubChange}
            onClearRequest={() => setConfirmMode('all')}
            onEnterScores={() => handleNavigate(preferences.defaultEntryPage)}
            onExportNoShow={handleOpenNoShowExportDialog}
          />
        )}

        {state.page === 'card' && (
          <ScorecardPage
            week={week}
            course={selectedCourse}
            teamAInfo={teamAInfo}
            teamBInfo={teamBInfo}
            teamAPlayers={teamAPlayers}
            teamBPlayers={teamBPlayers}
            activePlayers={activePlayers}
            scores={state.scores}
            onScoreChange={handleScoreChange}
            onGoSetup={() => handleNavigate('match')}
            onBackToHoleEntry={() => handleNavigate('hole')}
            onGoSummary={() => handleNavigate('summary')}
            onClearRequest={() => setConfirmMode('scores')}
            onExport={handleOpenExportDialog}
            isExporting={isExporting}
          />
        )}

        {state.page === 'hole' && (
          <HoleEntryPage
            week={week}
            course={selectedCourse}
            activeHole={state.activeHole}
            teamAInfo={teamAInfo}
            teamBInfo={teamBInfo}
            teamAPlayers={teamAPlayers}
            teamBPlayers={teamBPlayers}
            scores={state.scores}
            onSelectHole={(holeIndex) =>
              setState((prev) => ({ ...prev, activeHole: holeIndex }))
            }
            onScoreChange={handleScoreChange}
            onClearRequest={() => setConfirmMode('hole')}
            onGoSetup={() => handleNavigate('match')}
            onGoScorecard={() => handleNavigate('card')}
            onGoSummary={() => handleNavigate('summary')}
            onExport={handleOpenExportDialog}
            isExporting={isExporting}
          />
        )}

        {state.page === 'summary' && (
          <SummaryPage
            week={week}
            course={selectedCourse}
            teamAInfo={teamAInfo}
            teamBInfo={teamBInfo}
            teamAPlayers={teamAPlayers}
            teamBPlayers={teamBPlayers}
            scores={state.scores}
            onGoSetup={() => handleNavigate('match')}
            onGoScorecard={() => handleNavigate('card')}
            onGoHoleEntry={() => handleNavigate('hole')}
            onExport={
              allPlayersNoShow ? handleOpenNoShowExportDialog : handleOpenExportDialog
            }
            isExporting={isExporting}
            allPlayersNoShow={allPlayersNoShow}
            exportStatus={exportStatus}
            onDismissExportStatus={() => setExportStatus(null)}
          />
        )}

        {state.page === 'matchups' && (
          <MatchupsPage
            week={week}
            isLoading={isWeekLoading}
            schedule={schedule}
            scheduleSource={scheduleSource}
            teams={teams}
            courses={courses}
            standings={standings}
            handicaps={handicaps}
            playerStatuses={playerStatuses}
            currentUser={currentUser}
            onOpenSchedule={() => handleNavigate('schedule')}
          />
        )}

        {state.page === 'schedule' && (
          <SchedulePage
            week={week}
            isLoading={isWeekLoading}
            schedule={schedule}
            scheduleSource={scheduleSource}
            teams={teams}
            courses={courses}
            playerStatuses={playerStatuses}
            currentUser={currentUser}
          />
        )}

        {state.page === 'standings' && (
          <StandingsPage
            week={week}
            isLoading={isWeekLoading}
            teams={teams}
            standings={standings}
            pointsSource={pointsSource}
          />
        )}

        {state.page === 'handicaps' && (
          <HandicapsPage
            week={week}
            isLoading={isWeekLoading}
            teams={teams}
            subs={subs}
            handicaps={handicaps}
            handicapsSource={handicapsSource}
          />
        )}

        {state.page === 'absence' && (
          <AbsencePage
            week={week}
            currentUser={currentUser}
            isAdmin={isCurrentUserAdmin}
            isLoading={isWeekLoading}
            teams={teams}
            subs={subs}
            allStatuses={playerStatuses}
            isSaving={isSavingStatus}
            saveFeedback={statusSaveFeedback}
            onSaveStatus={handleSavePlayerStatus}
            onRefresh={() => void refreshLeagueData({ preserveRecentSaves: false })}
          />
        )}

        {state.page === 'contacts' && (
          <ContactInfoPage
            currentUser={currentUser}
            loginNames={loginNames}
            contacts={contacts}
            contactsAvailable={contactsSource === 'live'}
            isLoading={isWeekLoading}
            isSaving={isSavingContact}
            onSaveContact={handleSaveContactInfo}
          />
        )}

        {state.page === 'preferences' && (
          <PreferencesPage
            currentUser={currentUser}
            theme={theme}
            preferences={preferences}
            preferencesAvailable={preferencesSource === 'live'}
            isLoading={isWeekLoading}
            isSaving={isSavingPreferences}
            saveFeedback={preferencesFeedback}
            onChangeTheme={handleSetTheme}
            onUpdatePreferences={(patch) => void handleUpdatePreferences(patch)}
          />
        )}

        {isCurrentUserAdmin && state.page === 'admin' && isAdminUnlocked && (
          <AdminPage
            week={week}
            isLoading={isWeekLoading}
            courses={courses}
            teams={teams}
            subs={subs}
            schedule={schedule}
            adminScores={adminWeekScores}
            adminTeamPoints={adminWeekTeamPoints}
            isSavingWeek={isSavingWeek}
            darkModeEnabled={darkModeButtonEnabled}
            isSavingDarkMode={isSavingDarkMode}
            isSavingPlayer={isSavingPlayer}
            isSavingSub={isSavingSub}
            isDeletingSub={isDeletingSub}
            isLoadingWeekData={isLoadingWeekData}
            isSavingScore={isSavingScore}
            isSavingTeamPoints={isSavingTeamPoints}
            isSavingSchedule={isSavingSchedule}
            isSendingWeeklyEmail={isSendingWeeklyEmail}
            feedback={adminFeedback}
            onUpdateWeek={handleAdminUpdateWeek}
            onUpdateDarkMode={handleAdminUpdateDarkMode}
            onAddPlayer={handleAdminAddPlayer}
            onAddSub={handleAdminAddSub}
            onDeleteSub={handleAdminDeleteSub}
            onLoadWeekData={handleAdminLoadWeekData}
            onSavePlayerScore={handleAdminSavePlayerScore}
            onSaveTeamPoints={handleAdminSaveTeamPoints}
            onSaveWeekSchedule={handleAdminSaveWeekSchedule}
            onSendWeeklyEmail={handleAdminSendWeeklyEmail}
            onRefresh={() => void refreshLeagueData({ preserveRecentSaves: false })}
            onLockAdmin={handleLockAdmin}
          />
        )}
      </main>

      <LoginDialog
        open={switchUserOpen}
        loginNames={loginNames}
        initialUser={currentUser ?? ''}
        isLoading={isWeekLoading}
        canCancel
        promptMessage={
          pendingPage
            ? `Select your name to open ${getSectionForPage(pendingPage).label}.`
            : undefined
        }
        onSubmit={handleLoginSubmit}
        onCancel={() => {
          setPendingPage(null);
          setSwitchUserOpen(false);
        }}
      />

      <AdminPasswordDialog
        open={adminAuthOpen}
        isVerifying={isVerifyingAdmin}
        errorMessage={adminAuthError}
        onSubmit={handleAdminAuthSubmit}
        onCancel={() => {
          if (!isVerifyingAdmin) {
            setAdminAuthOpen(false);
            setAdminAuthError(null);
          }
        }}
      />

      <ConfirmDialog
        open={confirmMode !== null}
        title={
          confirmMode === 'all'
            ? 'Reset Match Setup?'
            : confirmMode === 'hole'
              ? `Clear Hole ${state.activeHole + 1} Scores?`
              : 'Clear Entered Scores?'
        }
        message={
          confirmMode === 'all'
            ? 'This will reset course, team selections and all entered scores.'
            : confirmMode === 'hole'
              ? `This will wipe all entered scores for Hole ${state.activeHole + 1} across all players.`
              : 'This will wipe all entered hole scores across all 9 holes and reset the active hole to Hole 1.'
        }
        confirmLabel={
          confirmMode === 'all'
            ? 'Reset All'
            : confirmMode === 'hole'
              ? 'Clear Hole'
              : 'Clear Scores'
        }
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmMode(null)}
      />

      <ExportDialog
        open={exportDialogOpen}
        week={week}
        courseName={
          exportMode === 'noshow' && !selectedCourse
            ? 'All Players No-Show'
            : (selectedCourse?.name ?? '')
        }
        submittedBy={currentUser ?? ''}
        isExporting={isExporting}
        onConfirm={handleConfirmExport}
        onCancel={() => {
          if (!isExporting) setExportDialogOpen(false);
        }}
      />
    </div>
  );
}
