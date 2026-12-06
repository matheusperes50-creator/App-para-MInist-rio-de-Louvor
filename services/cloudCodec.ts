import {
  AttendanceConfirmation,
  AttendanceEvent,
  ExternalEvent,
  LookStyle,
  Member,
  RehearsalNote,
  Role,
  Schedule,
  ScheduleAssignment,
  ScheduleSong,
  Song,
  SongStatus
} from '../types';

export interface CloudPayload {
  members?: Member[];
  songs?: Song[];
  schedules?: Schedule[];
  events?: ExternalEvent[];
  styles?: LookStyle[];
  notes?: RehearsalNote[];
  announcements?: string;
  attendanceEvents?: AttendanceEvent[];
}

const ROLE_ENUM_TO_CODE: Record<string, string> = {
  [Role.MINISTER]: 'M',
  [Role.VOCAL]: 'V',
  [Role.GUITAR]: 'G',
  [Role.BASS]: 'B',
  [Role.DRUMS]: 'D',
  [Role.KEYS]: 'K',
  [Role.OTHER]: 'O'
};

const CODE_TO_ROLE_ENUM: Record<string, Role> = {
  M: Role.MINISTER,
  V: Role.VOCAL,
  G: Role.GUITAR,
  B: Role.BASS,
  D: Role.DRUMS,
  K: Role.KEYS,
  O: Role.OTHER
};

const ASSIGN_ROLE_TO_CODE: Record<string, string> = {
  Ministro: 'M',
  'Vocal Líder': 'L',
  Vocal: 'V',
  Teclado: 'T',
  Violão: 'O',
  Guitarra: 'G',
  Baixo: 'B',
  Bateria: 'D'
};

const CODE_TO_ASSIGN_ROLE: Record<string, string> = {
  M: 'Ministro',
  L: 'Vocal Líder',
  V: 'Vocal',
  T: 'Teclado',
  O: 'Violão',
  G: 'Guitarra',
  B: 'Baixo',
  D: 'Bateria'
};

const SERVICE_TYPE_TO_CODE: Record<string, string> = {
  'Culto de Domingo / Semana': 'C',
  'Domingo (Noite)': 'N',
  'Domingo (Manhã)': 'M',
  'Domingo/semana': 'S',
  'Quarta-feira': 'Q',
  'Evento Especial': 'E'
};

const CODE_TO_SERVICE_TYPE: Record<string, string> = {
  C: 'Culto de Domingo / Semana',
  N: 'Domingo (Noite)',
  M: 'Domingo (Manhã)',
  S: 'Domingo/semana',
  Q: 'Quarta-feira',
  E: 'Evento Especial'
};

const STATUS_TO_CODE: Record<string, number> = {
  [SongStatus.READY]: 0,
  [SongStatus.REHEARSING]: 1,
  [SongStatus.PENDING]: 2
};

const CODE_TO_STATUS: Record<number, SongStatus> = {
  0: SongStatus.READY,
  1: SongStatus.REHEARSING,
  2: SongStatus.PENDING
};

const ATT_STATUS_TO_CODE: Record<string, number> = {
  confirmed: 1,
  declined: 0,
  pending: 2
};

const CODE_TO_ATT_STATUS: Record<number, AttendanceConfirmation['status']> = {
  1: 'confirmed',
  0: 'declined',
  2: 'pending'
};

const trimTuple = (arr: any[]): any[] => {
  const copy = [...arr];
  while (
    copy.length > 0 &&
    (copy[copy.length - 1] === '' ||
      copy[copy.length - 1] === undefined ||
      copy[copy.length - 1] === null)
  ) {
    copy.pop();
  }
  return copy;
};

const arraysEqual = (a: string[] = [], b: string[] = []): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

/**
 * Compacts the full ministry dataset into lossless, ultra-compact JSON arrays
 * inside the exact 8 top-level keys expected by the Google Sheets endpoint,
 * keeping well below Google Sheets' 50,000 characters-per-cell limit.
 */
export const compactPayloadForCloud = (payload: CloudPayload) => {
  // Members: [id, name, rolesCodes, isActive (1|0), birthDate, nonDataUriPhotoUrl]
  const cleanMembers = (payload.members || []).map(m => {
    const rolesCompact = (m.roles || []).map(r => ROLE_ENUM_TO_CODE[r] || r);
    const safePhoto =
      m.photoUrl && !m.photoUrl.startsWith('data:image') ? m.photoUrl : '';
    return trimTuple([
      m.id,
      m.name,
      rolesCompact,
      m.isActive ? 1 : 0,
      m.birthDate || '',
      safePhoto
    ]);
  });

  // Songs: [id, title, artist, key, statusCode, youtubeUrl, bpm, holyricsId]
  const cleanSongs = (payload.songs || []).map(s => {
    const statusCode = STATUS_TO_CODE[s.status] ?? 0;
    return trimTuple([
      s.id,
      s.title,
      s.artist || '',
      s.key || '',
      statusCode,
      s.youtubeUrl || '',
      s.bpm || '',
      s.holyricsId || ''
    ]);
  });

  // Schedules: [id, date, svcCode, songsCompact, assignsCompact, flags, obs, postSermonCompact, explicitLeaders, explicitVocals]
  const cleanSchedules = (payload.schedules || []).map(s => {
    const svcCode =
      SERVICE_TYPE_TO_CODE[s.serviceType || 'Domingo (Noite)'] ||
      s.serviceType ||
      'N';

    const songsCompact = (s.songs || []).map((sg: any) => {
      if (typeof sg === 'string') return sg;
      const id = sg?.id || '';
      const key = sg?.key || '';
      const conf = sg?.confirmed ? 1 : 0;
      if (!key && !conf) return id;
      return conf ? [id, key, 1] : [id, key];
    });

    const assignments = s.assignments || [];
    const assignsCompact = assignments.map(a => {
      const rCode = ASSIGN_ROLE_TO_CODE[a.role] || a.role;
      const flags = (a.confirmed ? 1 : 0) | (a.present ? 2 : 0);
      if (!rCode.includes(':') && !String(a.memberId).includes(':')) {
        return flags ? `${rCode}:${a.memberId}:${flags}` : `${rCode}:${a.memberId}`;
      }
      return trimTuple([rCode, a.memberId, flags || '']);
    });

    const derivedLeaders = assignments
      .filter(a => a.role === 'Ministro' || a.role === 'Vocal Líder')
      .map(a => a.memberId);
    const derivedVocals = assignments
      .filter(a => a.role === 'Vocal')
      .map(a => a.memberId);

    const explicitLeaders = arraysEqual(s.leaderIds || [], derivedLeaders)
      ? ''
      : s.leaderIds || [];
    const explicitVocals = arraysEqual(s.vocalIds || [], derivedVocals)
      ? ''
      : s.vocalIds || [];

    const flags = (s.confirmed ? 1 : 0) | (s.attendanceMarked ? 2 : 0);
    const obs = s.observations && s.observations.trim() ? s.observations.trim() : '';

    let postSermonCompact: any = '';
    if (s.postSermonSong) {
      if (typeof s.postSermonSong === 'string') {
        postSermonCompact = s.postSermonSong;
      } else {
        const psId = s.postSermonSong.id || '';
        const psKey = s.postSermonSong.key || '';
        const psConf = s.postSermonSong.confirmed ? 1 : 0;
        postSermonCompact = psConf
          ? [psId, psKey, 1]
          : psKey
          ? [psId, psKey]
          : psId;
      }
    }

    return trimTuple([
      s.id,
      s.date,
      svcCode,
      songsCompact,
      assignsCompact,
      flags || '',
      obs,
      postSermonCompact,
      explicitLeaders,
      explicitVocals
    ]);
  });

  // AttendanceEvents: [id, date, title, confirmationsCompact, time, description, deadline, createdScheduleId]
  const cleanAttendance = (payload.attendanceEvents || []).map(ae => {
    const confirmationsCompact = (ae.confirmations || []).map(c =>
      trimTuple([
        c.memberId,
        ATT_STATUS_TO_CODE[c.status] ?? 2,
        c.confirmedAt || '',
        c.note || ''
      ])
    );
    return trimTuple([
      ae.id,
      ae.date,
      ae.title,
      confirmationsCompact,
      ae.time || '',
      ae.description || '',
      ae.deadline || '',
      ae.createdScheduleId || ''
    ]);
  });

  return {
    members: cleanMembers,
    songs: cleanSongs,
    schedules: cleanSchedules,
    events: payload.events || [],
    styles: payload.styles || [],
    notes: payload.notes || [],
    announcements: payload.announcements ?? '',
    attendanceEvents: cleanAttendance
  };
};

/**
 * Expands either compacted tuples OR legacy verbose JSON objects back into
 * full application domain objects.
 */
export const expandMemberFromCloud = (
  raw: any,
  defaultMembers: Member[] = []
): Member => {
  if (Array.isArray(raw)) {
    const id = String(raw[0] ?? '');
    const defaultMatch = defaultMembers.find(dm => dm.id === id);
    const rolesRaw = Array.isArray(raw[2]) ? raw[2] : [];
    const roles = rolesRaw.map((r: string) => CODE_TO_ROLE_ENUM[r] || (r as Role));
    return {
      id,
      name: String(raw[1] ?? ''),
      roles,
      isActive: raw[3] === undefined ? true : Boolean(raw[3]),
      ...(raw[4] ? { birthDate: String(raw[4]) } : {}),
      photoUrl: raw[5] ? String(raw[5]) : defaultMatch?.photoUrl || ''
    };
  }

  const defaultMatch = defaultMembers.find(dm => dm.id === raw?.id);
  return {
    ...raw,
    roles: Array.isArray(raw?.roles) ? raw.roles : [],
    isActive: raw?.isActive !== false,
    photoUrl: raw?.photoUrl || defaultMatch?.photoUrl || ''
  };
};

export const expandSongFromCloud = (raw: any): Song => {
  if (Array.isArray(raw)) {
    const status = CODE_TO_STATUS[Number(raw[4] ?? 0)] || SongStatus.READY;
    return {
      id: String(raw[0] ?? ''),
      title: String(raw[1] ?? ''),
      artist: raw[2] !== undefined ? String(raw[2]) : '',
      key: raw[3] !== undefined ? String(raw[3]) : '',
      status,
      youtubeUrl: raw[5] ? String(raw[5]) : '',
      ...(raw[6] ? { bpm: Number(raw[6]) } : {}),
      ...(raw[7] ? { holyricsId: String(raw[7]) } : {})
    };
  }

  return {
    ...raw,
    status: raw?.status || SongStatus.READY,
    key: raw?.key || '',
    youtubeUrl: raw?.youtubeUrl || ''
  };
};

export const expandScheduleFromCloud = (raw: any): Schedule => {
  if (Array.isArray(raw)) {
    const id = String(raw[0] ?? '');
    const date = String(raw[1] ?? '');
    const svcCode = String(raw[2] ?? 'N');
    const serviceType = CODE_TO_SERVICE_TYPE[svcCode] || svcCode || 'Domingo (Noite)';

    const rawSongs = Array.isArray(raw[3]) ? raw[3] : [];
    const songs: ScheduleSong[] = rawSongs.map((item: any) => {
      if (typeof item === 'string') {
        return { id: item, key: '', confirmed: false };
      }
      if (Array.isArray(item)) {
        return {
          id: String(item[0] ?? ''),
          key: item[1] ? String(item[1]) : '',
          confirmed: Boolean(item[2])
        };
      }
      return {
        id: item?.id || '',
        key: item?.key || '',
        confirmed: Boolean(item?.confirmed)
      };
    });

    const rawAssigns = Array.isArray(raw[4]) ? raw[4] : [];
    const assignments: ScheduleAssignment[] = rawAssigns.map((item: any) => {
      if (typeof item === 'string') {
        const parts = item.split(':');
        const rCode = parts[0] || '';
        const memberId = parts[1] || '';
        const flags = Number(parts[2] || 0);
        return {
          role: CODE_TO_ASSIGN_ROLE[rCode] || rCode,
          memberId,
          confirmed: Boolean(flags & 1),
          present: Boolean(flags & 2)
        };
      }
      if (Array.isArray(item)) {
        const rCode = String(item[0] ?? '');
        const flags = Number(item[2] || 0);
        return {
          role: CODE_TO_ASSIGN_ROLE[rCode] || rCode,
          memberId: String(item[1] ?? ''),
          confirmed: Boolean(flags & 1),
          present: Boolean(flags & 2)
        };
      }
      return {
        role: item?.role || '',
        memberId: item?.memberId || '',
        confirmed: Boolean(item?.confirmed),
        present: Boolean(item?.present)
      };
    });

    const schFlags = Number(raw[5] || 0);
    const confirmed = Boolean(schFlags & 1);
    const attendanceMarked = Boolean(schFlags & 2);
    const observations = raw[6] ? String(raw[6]) : '';

    let postSermonSong: ScheduleSong | undefined = undefined;
    if (raw[7]) {
      const ps = raw[7];
      if (typeof ps === 'string') {
        postSermonSong = { id: ps, key: '' };
      } else if (Array.isArray(ps)) {
        postSermonSong = {
          id: String(ps[0] ?? ''),
          key: ps[1] ? String(ps[1]) : '',
          ...(ps[2] ? { confirmed: true } : {})
        };
      } else if (typeof ps === 'object') {
        postSermonSong = ps;
      }
    }

    const leaderIds = Array.isArray(raw[8])
      ? raw[8]
      : assignments
          .filter(a => a.role === 'Ministro' || a.role === 'Vocal Líder')
          .map(a => a.memberId);

    const vocalIds = Array.isArray(raw[9])
      ? raw[9]
      : assignments.filter(a => a.role === 'Vocal').map(a => a.memberId);

    const membersList = Array.from(
      new Set([
        ...leaderIds,
        ...vocalIds,
        ...assignments.map(a => a.memberId).filter(Boolean)
      ])
    );

    return {
      id,
      date,
      serviceType,
      members: membersList,
      assignments,
      songs,
      leaderIds,
      vocalIds,
      confirmed,
      attendanceMarked,
      observations,
      ...(postSermonSong ? { postSermonSong } : {})
    };
  }

  // Legacy verbose object format
  const leaderIds = Array.isArray(raw.leaderIds)
    ? raw.leaderIds
    : raw.leaderId
    ? [raw.leaderId]
    : [];

  const vocalIds = Array.isArray(raw.vocalIds) ? raw.vocalIds : [];

  const assignments: ScheduleAssignment[] = (raw.assignments || []).map((a: any) => ({
    role: a.role || '',
    memberId: a.memberId || '',
    confirmed: !!a.confirmed,
    present: !!a.present
  }));

  const songs: ScheduleSong[] = (raw.songs || []).map((songItem: any) => {
    if (typeof songItem === 'string') {
      return { id: songItem, key: '', confirmed: true };
    }
    return {
      id: songItem?.id || '',
      key: songItem?.key || '',
      confirmed: songItem?.confirmed ?? false
    };
  });

  const membersList =
    Array.isArray(raw.members) && raw.members.length > 0
      ? raw.members
      : Array.from(
          new Set([
            ...leaderIds,
            ...vocalIds,
            ...assignments.map(a => a.memberId).filter(Boolean)
          ])
        );

  return {
    ...raw,
    serviceType: raw.serviceType || 'Domingo (Noite)',
    leaderIds,
    vocalIds,
    assignments,
    songs,
    members: membersList,
    confirmed: !!raw.confirmed,
    attendanceMarked: !!raw.attendanceMarked,
    observations: raw.observations || ''
  };
};

export const expandAttendanceFromCloud = (raw: any): AttendanceEvent => {
  if (Array.isArray(raw)) {
    const rawConfs = Array.isArray(raw[3]) ? raw[3] : [];
    const confirmations: AttendanceConfirmation[] = rawConfs.map((c: any) => {
      if (Array.isArray(c)) {
        return {
          memberId: String(c[0] ?? ''),
          status: CODE_TO_ATT_STATUS[Number(c[1] ?? 2)] || 'pending',
          ...(c[2] ? { confirmedAt: String(c[2]) } : {}),
          ...(c[3] ? { note: String(c[3]) } : {})
        };
      }
      return c;
    });

    return {
      id: String(raw[0] ?? ''),
      date: String(raw[1] ?? ''),
      title: String(raw[2] ?? ''),
      confirmations,
      ...(raw[4] ? { time: String(raw[4]) } : {}),
      ...(raw[5] ? { description: String(raw[5]) } : {}),
      ...(raw[6] ? { deadline: String(raw[6]) } : {}),
      ...(raw[7] ? { createdScheduleId: String(raw[7]) } : {})
    };
  }

  return raw;
};
