import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { Members } from './components/Members';
import { Songs } from './components/Songs';
import { Schedules } from './components/Schedules';
import { LookStyle } from './components/LookStyle';
import { Login } from './components/Login';
import { Reports } from './components/Reports';
import { Events } from './components/Events';
import { AutoSchedules } from './components/AutoSchedules';
import { Notes } from './components/Notes';
import { Attendance } from './components/Attendance';
import { Settings } from './components/Settings';
import { Holyrics } from './components/Holyrics';
import { Member, Song, Schedule, ViewType, UserRoleType, SongStatus, ExternalEvent, LookStyle as LookStyleType, RehearsalNote, AttendanceEvent } from './types';
import { Cloud, RefreshCw, CheckCircle2, AlertCircle, LogOut, History, Download, Upload, X, ShieldAlert, ShieldCheck, FileSpreadsheet, RotateCcw, Database, Sun, Moon } from 'lucide-react';
import { useTheme } from './themeContext';
import { 
  DEFAULT_MEMBERS, 
  DEFAULT_SONGS, 
  DEFAULT_SCHEDULES, 
  DEFAULT_STYLES, 
  DEFAULT_NOTES, 
  DEFAULT_EVENTS, 
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_ATTENDANCE_EVENTS
} from './initialData';
import {
  CloudPayload,
  compactPayloadForCloud,
  expandAttendanceFromCloud,
  expandMemberFromCloud,
  expandScheduleFromCloud,
  expandSongFromCloud
} from './services/cloudCodec';

export { compactPayloadForCloud };

const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyeUYtQd3mDz6cBQxTrJm_jPcV-_ywtI7yxWOQNdfKKFprEXouHdlbUshccSy2DF34I/exec';
const DIRTY_SYNC_STORAGE_KEY = 'louvor_dirty_cloud_sync';

// Check if current URL directs straight to attendance
const checkIsAttendanceDirectLink = () => {
  if (typeof window === 'undefined') return false;
  const urlParams = new URLSearchParams(window.location.search);
  const viewParam = (urlParams.get('view') || urlParams.get('aba') || urlParams.get('page') || '').toLowerCase();
  const hash = (window.location.hash || '').toLowerCase();
  return viewParam === 'presenca' || viewParam === 'attendance' || hash.includes('presenca') || hash.includes('attendance');
};

// Purge any outdated mock test cache if it contains old dummy names from previous testing
const checkAndPurgeOldMockCache = () => {
  if (typeof window === 'undefined') return;
  try {
    const saved = localStorage.getItem('louvor_members');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.some((m: any) => m.name === 'Matheus Peres' || m.name === 'Lucas Silva' || m.name === 'Ana Paula Rocha')) {
        localStorage.removeItem('louvor_members');
        localStorage.removeItem('louvor_songs');
        localStorage.removeItem('louvor_schedules');
        localStorage.removeItem('louvor_events');
        localStorage.removeItem('louvor_styles');
        localStorage.removeItem('louvor_notes');
        localStorage.removeItem('louvor_announcements');
        localStorage.removeItem('louvor_attendance');
      }
    }
  } catch {}
};
checkAndPurgeOldMockCache();

export const App: React.FC = () => {
  const isDirectAttendance = checkIsAttendanceDirectLink();
  const [view, setView] = useState<ViewType>(() => isDirectAttendance ? 'attendance' : 'dashboard');
  const [userRole, setUserRole] = useState<UserRoleType>(() => {
    if (isDirectAttendance) return 'member';
    try {
      const saved = localStorage.getItem('louvor_user_role') as UserRoleType;
      if (saved === 'admin' || saved === 'member') return saved;
    } catch {}
    return 'guest';
  });

  const { isDark, toggleTheme } = useTheme();
  
  const [isSyncing, setIsSyncing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [syncErrorMessage, setSyncErrorMessage] = useState<string | null>(null);
  const [hasFetchedFromCloud, setHasFetchedFromCloud] = useState(false);
  const [restoreFeedback, setRestoreFeedback] = useState<string | null>(null);
  const [holyricsPreselectedScheduleId, setHolyricsPreselectedScheduleId] = useState<string | null>(null);
  const [lastSavedTimestamp, setLastSavedTimestamp] = useState<string | null>(() => {
    try { return localStorage.getItem('louvor_last_saved_time'); } catch { return null; }
  });

  // Keep user role persisted so page reloads do not drop admin privileges
  useEffect(() => {
    try {
      if (userRole !== 'guest') {
        localStorage.setItem('louvor_user_role', userRole);
      } else {
        localStorage.removeItem('louvor_user_role');
      }
    } catch {}
  }, [userRole]);

  // Synchronize view with URL query/hash changes
  useEffect(() => {
    const handleUrlChange = () => {
      if (checkIsAttendanceDirectLink()) {
        setView('attendance');
        setUserRole(prev => prev === 'guest' ? 'member' : prev);
      }
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);
  
  const [members, setMembers] = useState<Member[]>(() => {
    try {
      const saved = localStorage.getItem('louvor_members');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return DEFAULT_MEMBERS;
  });

  const [currentMemberId, setCurrentMemberId] = useState<string>(() => {
    try {
      return localStorage.getItem('louvor_current_member_id') || '';
    } catch {
      return '';
    }
  });

  const currentMember = useMemo(() => {
    return members.find(m => m.id === currentMemberId) || null;
  }, [members, currentMemberId]);

  const [songs, setSongs] = useState<Song[]>(() => {
    try {
      const saved = localStorage.getItem('louvor_songs');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((s: any) => ({ ...s, status: s.status || SongStatus.READY }));
      }
    } catch {}
    return DEFAULT_SONGS;
  });

  const [schedules, setSchedules] = useState<Schedule[]>(() => {
    try {
      const saved = localStorage.getItem('louvor_schedules');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return DEFAULT_SCHEDULES;
  });

  const [events, setEvents] = useState<ExternalEvent[]>(() => {
    try {
      const saved = localStorage.getItem('louvor_events');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return DEFAULT_EVENTS;
  });

  const [styles, setStyles] = useState<LookStyleType[]>(() => {
    try {
      const saved = localStorage.getItem('louvor_styles');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return DEFAULT_STYLES;
  });

  const [notes, setNotes] = useState<RehearsalNote[]>(() => {
    try {
      const saved = localStorage.getItem('louvor_notes');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return DEFAULT_NOTES;
  });

  const [announcements, setAnnouncements] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('louvor_announcements');
      if (saved && saved.trim()) return saved;
    } catch {}
    return DEFAULT_ANNOUNCEMENTS;
  });

  const [attendanceEvents, setAttendanceEvents] = useState<AttendanceEvent[]>(() => {
    try {
      const saved = localStorage.getItem('louvor_attendance');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {}
    return DEFAULT_ATTENDANCE_EVENTS;
  });

  // Keep live references to state
  const userRoleRef = useRef(userRole);
  const membersRef = useRef(members);
  const songsRef = useRef(songs);
  const schedulesRef = useRef(schedules);
  const eventsRef = useRef(events);
  const stylesRef = useRef(styles);
  const notesRef = useRef(notes);
  const announcementsRef = useRef(announcements);
  const attendanceEventsRef = useRef(attendanceEvents);

  useEffect(() => { userRoleRef.current = userRole; }, [userRole]);
  useEffect(() => { membersRef.current = members; }, [members]);
  useEffect(() => { songsRef.current = songs; }, [songs]);
  useEffect(() => { schedulesRef.current = schedules; }, [schedules]);
  useEffect(() => { eventsRef.current = events; }, [events]);
  useEffect(() => { stylesRef.current = styles; }, [styles]);
  useEffect(() => { notesRef.current = notes; }, [notes]);
  useEffect(() => { announcementsRef.current = announcements; }, [announcements]);
  useEffect(() => { attendanceEventsRef.current = attendanceEvents; }, [attendanceEvents]);

  // Persisted dirty flag prevents stale auto-syncs from overwriting unsaved local edits
  const dirtyCloudSyncRef = useRef<boolean>((() => {
    try {
      return localStorage.getItem(DIRTY_SYNC_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  })());

  const markCloudDirty = useCallback((dirty: boolean) => {
    dirtyCloudSyncRef.current = dirty;
    try {
      if (dirty) {
        localStorage.setItem(DIRTY_SYNC_STORAGE_KEY, '1');
      } else {
        localStorage.removeItem(DIRTY_SYNC_STORAGE_KEY);
      }
    } catch {}
  }, []);

  const cloudCharCount = useMemo(() => {
    try {
      return JSON.stringify(
        compactPayloadForCloud({
          members,
          songs,
          schedules,
          events,
          styles,
          notes,
          announcements,
          attendanceEvents
        })
      ).length;
    } catch {
      return 0;
    }
  }, [members, songs, schedules, events, styles, notes, announcements, attendanceEvents]);

  // Sync state to localStorage immediately whenever state changes
  useEffect(() => {
    try {
      localStorage.setItem('louvor_members', JSON.stringify(members));
      localStorage.setItem('louvor_songs', JSON.stringify(songs));
      localStorage.setItem('louvor_schedules', JSON.stringify(schedules));
      localStorage.setItem('louvor_events', JSON.stringify(events));
      localStorage.setItem('louvor_styles', JSON.stringify(styles));
      localStorage.setItem('louvor_notes', JSON.stringify(notes));
      localStorage.setItem('louvor_announcements', announcements);
      localStorage.setItem('louvor_attendance', JSON.stringify(attendanceEvents));
    } catch (e) {
      console.error('Falha ao salvar no localStorage:', e);
    }
  }, [members, songs, schedules, events, styles, notes, announcements, attendanceEvents]);

  const handleLogout = () => {
    try { localStorage.removeItem('louvor_user_role'); } catch {}
    userRoleRef.current = 'guest';
    setUserRole('guest');
    setView(checkIsAttendanceDirectLink() ? 'attendance' : 'dashboard');
  };

  // Queue of pending data & caller resolvers to be written to Google Sheets
  const pendingSaveRef = useRef<CloudPayload | null>(null);
  const pendingResolversRef = useRef<Array<(ok: boolean) => void>>([]);
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingProcessRef = useRef(false);

  // Helper to inspect CORS response body so Apps Script HTML exceptions or JSON errors never appear as success
  const verifyAppsScriptResponse = async (res: Response): Promise<{ ok: boolean; serverError?: string }> => {
    if (res.type === 'opaque') {
      return { ok: true };
    }
    if (!res.ok) {
      return { ok: false, serverError: `HTTP ${res.status}` };
    }
    try {
      const text = (await res.text()).trim();
      if (!text) return { ok: true };
      if (/^<!doctype\s+html|^<html/i.test(text)) {
        return { ok: false, serverError: 'Resposta HTML inesperada da planilha Google' };
      }
      if (text.startsWith('{')) {
        const parsed = JSON.parse(text);
        if (parsed && (parsed.status === 'error' || parsed.success === false || parsed.error)) {
          return { ok: false, serverError: String(parsed.error || parsed.message || 'Erro retornado pela planilha') };
        }
      }
      return { ok: true };
    } catch {
      // If text reading/parsing itself throws unexpectedly, allow HTTP ok status
      return { ok: true };
    }
  };

  // Serialized, atomic cloud save engine - ensures only ONE save request in-flight at a time
  const executeCloudSave = useCallback(async (): Promise<void> => {
    if (isSavingProcessRef.current) return;
    isSavingProcessRef.current = true;
    setIsSyncing(true);
    setSyncStatus('idle');
    setSyncErrorMessage(null);

    try {
      while (pendingSaveRef.current) {
        const currentBatch = pendingSaveRef.current;
        const currentResolvers = pendingResolversRef.current;
        pendingSaveRef.current = null;
        pendingResolversRef.current = [];

        let batchSuccess = false;
        try {
          const rawPayload: CloudPayload = {
            members: currentBatch.members ?? membersRef.current ?? [],
            songs: currentBatch.songs ?? songsRef.current ?? [],
            schedules: currentBatch.schedules ?? schedulesRef.current ?? [],
            events: currentBatch.events ?? eventsRef.current ?? [],
            styles: currentBatch.styles ?? stylesRef.current ?? [],
            notes: currentBatch.notes ?? notesRef.current ?? [],
            announcements: currentBatch.announcements ?? announcementsRef.current ?? '',
            attendanceEvents: currentBatch.attendanceEvents ?? attendanceEventsRef.current ?? []
          };

          const compactPayload = compactPayloadForCloud(rawPayload);
          const compactJson = JSON.stringify(compactPayload);

          // If compacted payload grows past 45,000 chars, send split 45k chunks for multi-cell Apps Script
          const CELL_CHUNK_SIZE = 45000;
          let bodyStr = compactJson;
          if (compactJson.length > CELL_CHUNK_SIZE) {
            const chunks: string[] = [];
            for (let i = 0; i < compactJson.length; i += CELL_CHUNK_SIZE) {
              chunks.push(compactJson.slice(i, i + CELL_CHUNK_SIZE));
            }
            bodyStr = JSON.stringify({ chunks });
          }

          let lastErr: any = null;
          let serverRejected = false;

          // Attempt 1: Standard POST with Content-Type text/plain (CORS safelisted)
          try {
            const res = await fetch(SCRIPT_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: bodyStr
            });
            const check = await verifyAppsScriptResponse(res);
            if (check.ok) {
              batchSuccess = true;
            } else {
              serverRejected = true;
              lastErr = new Error(check.serverError || 'Erro ao gravar na planilha Google');
            }
          } catch (corsErr) {
            lastErr = corsErr;
            console.warn('Tentativa padrão de envio falhou, tentando fallback:', corsErr);
          }

          // Attempt 2: Fallback with no-cors ONLY when browser blocked CORS/redirect (never after explicit server rejection)
          if (!batchSuccess && !serverRejected) {
            try {
              await fetch(SCRIPT_URL, {
                method: 'POST',
                mode: 'no-cors',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: bodyStr
              });
              batchSuccess = true;
            } catch (noCorsErr) {
              lastErr = noCorsErr;
              console.error('Tentativa fallback no-cors falhou:', noCorsErr);
            }
          }

          if (!batchSuccess) {
            throw lastErr || new Error('Falha ao comunicar com a planilha Google');
          }

          const nowFormatted = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          setLastSavedTimestamp(nowFormatted);
          try { localStorage.setItem('louvor_last_saved_time', nowFormatted); } catch {}
          setSyncStatus('success');
          setSyncErrorMessage(null);
          setHasFetchedFromCloud(true);

          if (!pendingSaveRef.current) {
            markCloudDirty(false);
          }
          currentResolvers.forEach(resolve => resolve(true));
        } catch (batchError: any) {
          console.error('Erro ao persistir dados na planilha Google:', batchError);
          setSyncStatus('error');
          setSyncErrorMessage(batchError?.message || 'Erro ao salvar na planilha Google');
          markCloudDirty(true);
          currentResolvers.forEach(resolve => resolve(false));
        }
      }
    } finally {
      isSavingProcessRef.current = false;
      setIsSyncing(false);

      if (pendingResolversRef.current.length > 0 && !pendingSaveRef.current) {
        const dangling = pendingResolversRef.current;
        pendingResolversRef.current = [];
        dangling.forEach(resolve => resolve(false));
      }

      if (pendingSaveRef.current) {
        setTimeout(() => {
          if (!isSavingProcessRef.current && pendingSaveRef.current) {
            void executeCloudSave();
          }
        }, 0);
      }

      setTimeout(() => {
        setSyncStatus(prev => prev === 'success' ? 'idle' : prev);
      }, 4000);
    }
  }, [markCloudDirty]);

  // Public save function: persists immediately locally, coalesces rapid sequential updates, and awaits real cloud result
  const saveToCloudNow = useCallback((overridePayload?: CloudPayload): Promise<boolean> => {
    const currentRole = userRoleRef.current;
    if (currentRole !== 'admin' && !overridePayload?.attendanceEvents) {
      return Promise.resolve(false);
    }

    // 1. Immediately apply to local state, refs, and localStorage
    if (overridePayload?.members) {
      membersRef.current = overridePayload.members;
      setMembers(overridePayload.members);
      try { localStorage.setItem('louvor_members', JSON.stringify(overridePayload.members)); } catch {}
    }
    if (overridePayload?.songs) {
      songsRef.current = overridePayload.songs;
      setSongs(overridePayload.songs);
      try { localStorage.setItem('louvor_songs', JSON.stringify(overridePayload.songs)); } catch {}
    }
    if (overridePayload?.schedules) {
      schedulesRef.current = overridePayload.schedules;
      setSchedules(overridePayload.schedules);
      try { localStorage.setItem('louvor_schedules', JSON.stringify(overridePayload.schedules)); } catch {}
    }
    if (overridePayload?.events) {
      eventsRef.current = overridePayload.events;
      setEvents(overridePayload.events);
      try { localStorage.setItem('louvor_events', JSON.stringify(overridePayload.events)); } catch {}
    }
    if (overridePayload?.styles) {
      stylesRef.current = overridePayload.styles;
      setStyles(overridePayload.styles);
      try { localStorage.setItem('louvor_styles', JSON.stringify(overridePayload.styles)); } catch {}
    }
    if (overridePayload?.notes) {
      notesRef.current = overridePayload.notes;
      setNotes(overridePayload.notes);
      try { localStorage.setItem('louvor_notes', JSON.stringify(overridePayload.notes)); } catch {}
    }
    if (overridePayload?.announcements !== undefined) {
      announcementsRef.current = overridePayload.announcements;
      setAnnouncements(overridePayload.announcements);
      try { localStorage.setItem('louvor_announcements', overridePayload.announcements); } catch {}
    }
    if (overridePayload?.attendanceEvents) {
      attendanceEventsRef.current = overridePayload.attendanceEvents;
      setAttendanceEvents(overridePayload.attendanceEvents);
      try { localStorage.setItem('louvor_attendance', JSON.stringify(overridePayload.attendanceEvents)); } catch {}
    }

    // 2. Mark dirty & enqueue into coalesced pending batch
    markCloudDirty(true);
    pendingSaveRef.current = {
      ...(pendingSaveRef.current || {}),
      ...(overridePayload || {})
    };

    return new Promise<boolean>((resolve) => {
      pendingResolversRef.current.push(resolve);

      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
      }

      // Micro-batch synchronous calls (e.g. setSongs + setSchedules + onSaveToCloud) into one POST
      flushTimerRef.current = setTimeout(() => {
        flushTimerRef.current = null;
        if (!isSavingProcessRef.current) {
          void executeCloudSave();
        }
      }, 25);
    });
  }, [executeCloudSave, markCloudDirty]);

  // Dedicated update handlers (computed via live refs so React state updaters stay pure)
  const handleSetMembers = useCallback((action: React.SetStateAction<Member[]>) => {
    const updated = typeof action === 'function' ? action(membersRef.current) : action;
    membersRef.current = updated;
    setMembers(updated);
    try { localStorage.setItem('louvor_members', JSON.stringify(updated)); } catch {}
    if (userRoleRef.current === 'admin') {
      void saveToCloudNow({ members: updated });
    }
  }, [saveToCloudNow]);

  const handleSetSongs = useCallback((action: React.SetStateAction<Song[]>) => {
    const updated = typeof action === 'function' ? action(songsRef.current) : action;
    songsRef.current = updated;
    setSongs(updated);
    try { localStorage.setItem('louvor_songs', JSON.stringify(updated)); } catch {}
    if (userRoleRef.current === 'admin') {
      void saveToCloudNow({ songs: updated });
    }
  }, [saveToCloudNow]);

  const handleSetSchedules = useCallback((action: React.SetStateAction<Schedule[]>) => {
    const updated = typeof action === 'function' ? action(schedulesRef.current) : action;
    schedulesRef.current = updated;
    setSchedules(updated);
    try { localStorage.setItem('louvor_schedules', JSON.stringify(updated)); } catch {}
    if (userRoleRef.current === 'admin') {
      void saveToCloudNow({ schedules: updated });
    }
  }, [saveToCloudNow]);

  const handleSetEvents = useCallback((action: React.SetStateAction<ExternalEvent[]>) => {
    const updated = typeof action === 'function' ? action(eventsRef.current) : action;
    eventsRef.current = updated;
    setEvents(updated);
    try { localStorage.setItem('louvor_events', JSON.stringify(updated)); } catch {}
    if (userRoleRef.current === 'admin') {
      void saveToCloudNow({ events: updated });
    }
  }, [saveToCloudNow]);

  const handleSetStyles = useCallback((action: React.SetStateAction<LookStyleType[]>) => {
    const updated = typeof action === 'function' ? action(stylesRef.current) : action;
    stylesRef.current = updated;
    setStyles(updated);
    try { localStorage.setItem('louvor_styles', JSON.stringify(updated)); } catch {}
    if (userRoleRef.current === 'admin') {
      void saveToCloudNow({ styles: updated });
    }
  }, [saveToCloudNow]);

  const handleSetNotes = useCallback((action: React.SetStateAction<RehearsalNote[]>) => {
    const updated = typeof action === 'function' ? action(notesRef.current) : action;
    notesRef.current = updated;
    setNotes(updated);
    try { localStorage.setItem('louvor_notes', JSON.stringify(updated)); } catch {}
    if (userRoleRef.current === 'admin') {
      void saveToCloudNow({ notes: updated });
    }
  }, [saveToCloudNow]);

  const handleSetAttendanceEvents = useCallback((action: React.SetStateAction<AttendanceEvent[]>) => {
    const updated = typeof action === 'function' ? action(attendanceEventsRef.current) : action;
    attendanceEventsRef.current = updated;
    setAttendanceEvents(updated);
    try { localStorage.setItem('louvor_attendance', JSON.stringify(updated)); } catch {}
    void saveToCloudNow({ attendanceEvents: updated });
  }, [saveToCloudNow]);

  // SYNC FROM SHEETS:
  // Reads authoritative cloud data and updates state and localStorage directly so all devices match.
  const syncFromSheets = useCallback(async (isAuto = false, forceReplace = false) => {
    // Protect local unsaved edits from being overwritten by stale cloud data
    if (!forceReplace && (isSavingProcessRef.current || pendingSaveRef.current || flushTimerRef.current || dirtyCloudSyncRef.current)) {
      if (dirtyCloudSyncRef.current && !isSavingProcessRef.current && !pendingSaveRef.current && !flushTimerRef.current && userRoleRef.current === 'admin') {
        void saveToCloudNow();
      }
      return;
    }

    if (!isAuto) setIsSyncing(true);
    setSyncStatus('idle');

    try {
      const fetchUrl = `${SCRIPT_URL}?_t=${Date.now()}`;
      const response = await fetch(fetchUrl);

      if (!response.ok) {
        console.warn('Falha HTTP ao conectar com a planilha:', response.status);
        if (!isAuto) setSyncStatus('error');
        return;
      }

      const text = await response.text();
      let data: any = null;
      try {
        const trimmed = (text || '').trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          const parsedInitial = JSON.parse(trimmed);
          // Auto-detect if multi-cell chunks were returned in any supported cell-splitting format
          if (Array.isArray(parsedInitial) && parsedInitial.length > 0 && typeof parsedInitial[0] === 'string') {
            data = JSON.parse(parsedInitial.join(''));
          } else if (Array.isArray(parsedInitial) && parsedInitial.length > 0 && Array.isArray(parsedInitial[0])) {
            data = JSON.parse(parsedInitial.flat().filter(Boolean).join(''));
          } else if (parsedInitial && typeof parsedInitial === 'object' && Array.isArray(parsedInitial.chunks)) {
            data = JSON.parse(parsedInitial.chunks.join(''));
          } else if (parsedInitial && typeof parsedInitial === 'object' && Array.isArray(parsedInitial.cells)) {
            data = JSON.parse(parsedInitial.cells.join(''));
          } else {
            data = parsedInitial;
          }
        }
      } catch (parseErr) {
        console.warn('Dados recebidos da planilha não são JSON válido, mantendo dados locais intactos:', parseErr);
        if (!isAuto) setSyncStatus('error');
        return;
      }

      // Re-check dirty state after async network fetch before applying cloud data
      if (!forceReplace && (isSavingProcessRef.current || pendingSaveRef.current || flushTimerRef.current || dirtyCloudSyncRef.current)) {
        return;
      }

      if (data && typeof data === 'object') {
        // Members: expand tuple or object format from Google Sheets
        if (Array.isArray(data.members)) {
          const enrichedMembers = data.members.map((m: any) => expandMemberFromCloud(m, DEFAULT_MEMBERS));
          setMembers(enrichedMembers);
          membersRef.current = enrichedMembers;
          try {
            localStorage.setItem('louvor_members', JSON.stringify(enrichedMembers));
          } catch {}
        }

        // Songs: expand tuple or object format from Google Sheets
        if (Array.isArray(data.songs)) {
          const validSongs = data.songs.map((s: any) => expandSongFromCloud(s));
          setSongs(validSongs);
          songsRef.current = validSongs;
          try {
            localStorage.setItem('louvor_songs', JSON.stringify(validSongs));
          } catch {}
        }

        // Schedules: expand tuple or object format from Google Sheets
        if (Array.isArray(data.schedules)) {
          const normalized = data.schedules.map((sch: any) => expandScheduleFromCloud(sch));
          setSchedules(normalized);
          schedulesRef.current = normalized;
          try {
            localStorage.setItem('louvor_schedules', JSON.stringify(normalized));
          } catch {}
        }

        // Attendance: expand tuple or object format from Google Sheets
        const cloudAttendance = Array.isArray(data.attendanceEvents) ? data.attendanceEvents : (Array.isArray(data.attendance) ? data.attendance : null);
        if (Array.isArray(cloudAttendance)) {
          const normalizedAttendance = cloudAttendance.map((ae: any) => expandAttendanceFromCloud(ae));
          setAttendanceEvents(normalizedAttendance);
          attendanceEventsRef.current = normalizedAttendance;
          try {
            localStorage.setItem('louvor_attendance', JSON.stringify(normalizedAttendance));
          } catch {}
        }

        // Events: authoritative array from Google Sheets
        if (Array.isArray(data.events)) {
          setEvents(data.events);
          eventsRef.current = data.events;
          try {
            localStorage.setItem('louvor_events', JSON.stringify(data.events));
          } catch {}
        }

        // Notes: authoritative array from Google Sheets
        if (Array.isArray(data.notes)) {
          setNotes(data.notes);
          notesRef.current = data.notes;
          try {
            localStorage.setItem('louvor_notes', JSON.stringify(data.notes));
          } catch {}
        }

        // Styles: authoritative array from Google Sheets
        if (Array.isArray(data.styles)) {
          setStyles(data.styles);
          stylesRef.current = data.styles;
          try {
            localStorage.setItem('louvor_styles', JSON.stringify(data.styles));
          } catch {}
        }

        // Announcements: authoritative announcements string from Google Sheets
        if (typeof data.announcements === 'string') {
          setAnnouncements(data.announcements);
          announcementsRef.current = data.announcements;
          try {
            localStorage.setItem('louvor_announcements', data.announcements);
          } catch {}
        }

        if (forceReplace) {
          markCloudDirty(false);
        }
        setHasFetchedFromCloud(true);
        if (!isAuto) setSyncStatus('success');
      }
    } catch (error) {
      console.warn('Erro ao sincronizar da nuvem:', error);
      if (!isAuto) setSyncStatus('error');
    } finally {
      setIsSyncing(false);
      setInitialLoading(false);
      if (!isAuto) setTimeout(() => setSyncStatus('idle'), 3000);
    }
  }, [markCloudDirty, saveToCloudNow]);

  // Full manual sync
  const handleManualSync = useCallback(async () => {
    await syncFromSheets(false);
  }, [syncFromSheets]);

  // Settings sync bridge
  const handleSettingsSync = useCallback(async (force = false) => {
    await syncFromSheets(false, force);
  }, [syncFromSheets]);

  // Login handler that sets role, stores selected member and immediately triggers a cloud sync to load fresh data
  const handleLogin = useCallback((role: UserRoleType, selectedMember?: Member) => {
    userRoleRef.current = role;
    setUserRole(role);
    if (role !== 'admin' && (view === 'reports' || view === 'members' || view === 'auto-schedules')) {
      setView('dashboard');
    }
    if (selectedMember) {
      setCurrentMemberId(selectedMember.id);
      try {
        localStorage.setItem('louvor_current_member_id', selectedMember.id);
        localStorage.setItem('louvor_current_member_name', selectedMember.name);
      } catch (e) {}
    }
    syncFromSheets(true);
  }, [syncFromSheets, view]);

  // Initial cloud fetch from Google Sheets database immediately on initial mount
  useEffect(() => {
    syncFromSheets(true);
  }, [syncFromSheets]);

  // Periodic background sync (every 45s when document is visible) so all devices reflect real-time updates
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible' && !isSyncing) {
        syncFromSheets(true);
      }
    }, 45000);
    return () => clearInterval(interval);
  }, [isSyncing, syncFromSheets]);

  const handleUpdateAnnouncements = useCallback((val: string) => {
    setAnnouncements(val);
    announcementsRef.current = val;
    try {
      localStorage.setItem('louvor_announcements', val);
    } catch (e) {}
    if (userRoleRef.current === 'admin') {
      void saveToCloudNow({ announcements: val });
    }
  }, [saveToCloudNow]);

  // Export full JSON backup
  const handleExportBackup = () => {
    const backupData = {
      members,
      songs,
      schedules,
      events,
      styles,
      notes,
      announcements,
      attendanceEvents,
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_louvor_pibje_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setRestoreFeedback('Backup JSON exportado com sucesso!');
    setTimeout(() => setRestoreFeedback(null), 3500);
  };

  // Import full JSON backup
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed && typeof parsed === 'object') {
          if (Array.isArray(parsed.members)) {
            membersRef.current = parsed.members;
            setMembers(parsed.members);
          }
          if (Array.isArray(parsed.songs)) {
            songsRef.current = parsed.songs;
            setSongs(parsed.songs);
          }
          if (Array.isArray(parsed.schedules)) {
            schedulesRef.current = parsed.schedules;
            setSchedules(parsed.schedules);
          }
          if (Array.isArray(parsed.events)) {
            eventsRef.current = parsed.events;
            setEvents(parsed.events);
          }
          if (Array.isArray(parsed.styles)) {
            stylesRef.current = parsed.styles;
            setStyles(parsed.styles);
          }
          if (Array.isArray(parsed.notes)) {
            notesRef.current = parsed.notes;
            setNotes(parsed.notes);
          }
          if (typeof parsed.announcements === 'string') {
            announcementsRef.current = parsed.announcements;
            setAnnouncements(parsed.announcements);
          }
          if (Array.isArray(parsed.attendanceEvents)) {
            attendanceEventsRef.current = parsed.attendanceEvents;
            setAttendanceEvents(parsed.attendanceEvents);
          }

          setRestoreFeedback('Backup importado com sucesso! Sincronizando com a nuvem...');
          if (userRoleRef.current === 'admin') {
            await saveToCloudNow(parsed);
          }
          setTimeout(() => {
            setRestoreFeedback(null);
          }, 2500);
        }
      } catch (err) {
        setRestoreFeedback('Erro ao ler arquivo de backup. Verifique o formato JSON.');
      }
    };
    reader.readAsText(file);
  };

  // Reset all to default official PIBJE ministry data
  const handleResetToDefaultMinistryData = async () => {
    membersRef.current = DEFAULT_MEMBERS;
    songsRef.current = DEFAULT_SONGS;
    schedulesRef.current = DEFAULT_SCHEDULES;
    eventsRef.current = DEFAULT_EVENTS;
    stylesRef.current = DEFAULT_STYLES;
    notesRef.current = DEFAULT_NOTES;
    announcementsRef.current = DEFAULT_ANNOUNCEMENTS;
    attendanceEventsRef.current = DEFAULT_ATTENDANCE_EVENTS;

    setMembers(DEFAULT_MEMBERS);
    setSongs(DEFAULT_SONGS);
    setSchedules(DEFAULT_SCHEDULES);
    setEvents(DEFAULT_EVENTS);
    setStyles(DEFAULT_STYLES);
    setNotes(DEFAULT_NOTES);
    setAnnouncements(DEFAULT_ANNOUNCEMENTS);
    setAttendanceEvents(DEFAULT_ATTENDANCE_EVENTS);

    try {
      localStorage.setItem('louvor_members', JSON.stringify(DEFAULT_MEMBERS));
      localStorage.setItem('louvor_songs', JSON.stringify(DEFAULT_SONGS));
      localStorage.setItem('louvor_schedules', JSON.stringify(DEFAULT_SCHEDULES));
      localStorage.setItem('louvor_events', JSON.stringify(DEFAULT_EVENTS));
      localStorage.setItem('louvor_styles', JSON.stringify(DEFAULT_STYLES));
      localStorage.setItem('louvor_notes', JSON.stringify(DEFAULT_NOTES));
      localStorage.setItem('louvor_announcements', DEFAULT_ANNOUNCEMENTS);
      localStorage.setItem('louvor_attendance', JSON.stringify(DEFAULT_ATTENDANCE_EVENTS));
    } catch (e) {}

    setRestoreFeedback('Dados oficiais do Ministério PIBJE restaurados com sucesso! Sincronizando com a nuvem...');
    if (userRoleRef.current === 'admin') {
      await saveToCloudNow({
        members: DEFAULT_MEMBERS,
        songs: DEFAULT_SONGS,
        schedules: DEFAULT_SCHEDULES,
        events: DEFAULT_EVENTS,
        styles: DEFAULT_STYLES,
        notes: DEFAULT_NOTES,
        announcements: DEFAULT_ANNOUNCEMENTS,
        attendanceEvents: DEFAULT_ATTENDANCE_EVENTS
      });
    }
    setTimeout(() => {
      setRestoreFeedback(null);
    }, 2200);
  };

  if (userRole === 'guest') {
    return <Login onLogin={handleLogin} members={members} />;
  }

  const renderContent = () => {
    const isAdmin = userRole === 'admin';
    const syncProps = { 
      onSync: handleManualSync, 
      onSaveToCloud: saveToCloudNow, 
      isSyncing, 
      isAdmin 
    };

    switch (view) {
      case 'dashboard': 
        return <Dashboard members={members} songs={songs} schedules={schedules} announcements={announcements} setAnnouncements={handleUpdateAnnouncements} {...syncProps} />;
      case 'attendance':
        return (
          <Attendance 
            attendanceEvents={attendanceEvents} 
            setAttendanceEvents={handleSetAttendanceEvents} 
            members={members} 
            schedules={schedules} 
            setSchedules={handleSetSchedules} 
            setView={setView} 
            {...syncProps} 
          />
        );
      case 'members': 
        return <Members members={members} setMembers={handleSetMembers} {...syncProps} />;
      case 'songs': 
        return <Songs songs={songs} setSongs={handleSetSongs} schedules={schedules} filterMode="repertoire" {...syncProps} />;
      case 'new-songs': 
        return <Songs songs={songs} setSongs={handleSetSongs} schedules={schedules} filterMode="new" {...syncProps} />;
      case 'schedules': 
        return (
          <Schedules 
            schedules={schedules} 
            setSchedules={handleSetSchedules} 
            members={members} 
            songs={songs} 
            setSongs={handleSetSongs} 
            onSendToHolyrics={(scheduleId) => {
              setHolyricsPreselectedScheduleId(scheduleId);
              setView('holyrics');
            }}
            {...syncProps} 
          />
        );
      case 'reports': 
        return isAdmin 
          ? <Reports schedules={schedules} members={members} songs={songs} events={events} isAdmin={isAdmin} /> 
          : <Dashboard members={members} songs={songs} schedules={schedules} announcements={announcements} setAnnouncements={handleUpdateAnnouncements} {...syncProps} />;
      case 'events': 
        return <Events events={events} setEvents={handleSetEvents} members={members} songs={songs} isAdmin={isAdmin} />;
      case 'style': 
        return <LookStyle styles={styles} setStyles={handleSetStyles} {...syncProps} />;
      case 'auto-schedules': 
        return <AutoSchedules schedules={schedules} setSchedules={handleSetSchedules} members={members} setView={setView} attendanceEvents={attendanceEvents} {...syncProps} />;
      case 'notes': 
        return <Notes notes={notes} setNotes={handleSetNotes} songs={songs} {...syncProps} />;
      case 'holyrics':
        return (
          <Holyrics
            schedules={schedules}
            songs={songs}
            setSongs={handleSetSongs}
            isAdmin={isAdmin}
            preselectedScheduleId={holyricsPreselectedScheduleId}
            onClearPreselectedSchedule={() => setHolyricsPreselectedScheduleId(null)}
          />
        );
      case 'settings':
        return (
          <Settings 
            onSync={handleSettingsSync}
            isSyncing={isSyncing}
            syncStatus={syncStatus}
            syncErrorMessage={syncErrorMessage}
            cloudCharCount={cloudCharCount}
            hasFetchedFromCloud={hasFetchedFromCloud}
            members={members}
            songs={songs}
            schedules={schedules}
            attendanceEvents={attendanceEvents}
            isAdmin={isAdmin}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onRestoreDefaults={handleResetToDefaultMinistryData}
            restoreFeedback={restoreFeedback}
          />
        );
      default: 
        return null;
    }
  };

  return (
    <Layout 
      currentView={view} 
      setView={setView} 
      userRole={userRole}
      currentMember={currentMember}
      onSwitchMember={() => setUserRole('guest')}
    >
      {/* Barra superior limpa: status da planilha conectada, alternador de modo noturno e botão de sair */}
      <div className="flex justify-between items-center gap-3 mb-4 md:mb-6 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <div className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border flex items-center gap-2 transition-all ${
            hasFetchedFromCloud 
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' 
              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
          }`}>
            <Cloud size={12} /> {hasFetchedFromCloud ? 'Conectado à Planilha' : 'Offline / Local'}
          </div>

          {isSyncing && (
            <div className="flex items-center gap-1.5 text-[9px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 px-2.5 py-1 rounded-full border border-emerald-100 dark:border-emerald-800">
              <RefreshCw size={12} className="animate-spin" /> Sincronizando...
            </div>
          )}
          {syncStatus === 'success' && !isSyncing && (
            <div className="flex items-center gap-1.5 text-[9px] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 px-2.5 py-1 rounded-full border border-emerald-100 dark:border-emerald-800">
              <CheckCircle2 size={12} /> Salvo e Sincronizado {lastSavedTimestamp ? `(${lastSavedTimestamp})` : ''}
            </div>
          )}
          {syncStatus === 'error' && !isSyncing && (
            <div className="flex items-center gap-1.5 text-[9px] font-bold text-red-700 bg-red-50 dark:bg-red-950/60 dark:text-red-300 px-2.5 py-1 rounded-full border border-red-100 dark:border-red-800">
              <AlertCircle size={12} /> Erro de conexão
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          {/* Botão de Alternar Modo Noturno / Tela Escura */}
          <button
            onClick={toggleTheme}
            className={`flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-full border transition-all cursor-pointer shadow-xs ${
              isDark 
                ? 'bg-slate-900 border-slate-700 text-amber-300 hover:bg-slate-800 hover:border-slate-600' 
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
            title={isDark ? "Mudar para Modo Claro" : "Mudar para Modo Noturno (Tela Escura)"}
            aria-label="Alternar modo noturno"
          >
            {isDark ? <Sun size={13} className="text-amber-400" /> : <Moon size={13} className="text-slate-600" />}
            <span>{isDark ? 'Modo Claro' : 'Modo Noturno'}</span>
          </button>

          <button 
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-[9px] font-black text-slate-400 dark:text-slate-500 hover:text-red-500 uppercase tracking-widest transition-colors cursor-pointer px-3 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-900"
          >
            Sair <LogOut size={12} />
          </button>
        </div>
      </div>

      {renderContent()}
    </Layout>
  );
};

export default App;

