import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Schedule, Member, Song, ScheduleAssignment, ScheduleSong, SongStatus } from '../types';
import * as XLSX from 'xlsx';
import { 
  CalendarDays, 
  Plus, 
  Calendar as CalendarIcon, 
  Users, 
  Music, 
  Trash2, 
  X, 
  Check, 
  Mic2, 
  Guitar, 
  Drum, 
  Piano,
  MessageSquare,
  Copy,
  RefreshCw,
  Zap,
  Edit2,
  Filter,
  Search,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Square,
  CheckSquare,
  CheckCircle2,
  Circle,
  UserCheck,
  ExternalLink,
  GripVertical,
  MonitorPlay,
  ListMusic
} from 'lucide-react';
import { PlaylistModal, InitialPlaylistSong } from './PlaylistModal';

interface SchedulesProps {
  schedules: Schedule[];
  setSchedules: React.Dispatch<React.SetStateAction<Schedule[]>>;
  members: Member[];
  songs: Song[];
  setSongs: React.Dispatch<React.SetStateAction<Song[]>>;
  onSync: () => void;
  onSaveToCloud?: (payload?: any) => Promise<any>;
  isSyncing: boolean;
  isAdmin: boolean;
  onSendToHolyrics?: (scheduleId: string) => void;
}

const generateShortId = () => Math.random().toString(36).substring(2, 8).toUpperCase();

const formatDateSafely = (dateStr: string) => {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
};

const getDayOfWeek = (dateStr: string) => {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const dayName = date.toLocaleDateString('pt-BR', { weekday: 'long' });
  return dayName.charAt(0).toUpperCase() + dayName.slice(1);
};

export const Schedules: React.FC<SchedulesProps> = ({ 
  schedules = [], 
  setSchedules, 
  members = [], 
  songs = [], 
  setSongs,
  onSync,
  onSaveToCloud,
  isSyncing,
  isAdmin,
  onSendToHolyrics
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [serviceType, setServiceType] = useState('Domingo/semana');
  const [observations, setObservations] = useState('');
  const [postSermonItem, setPostSermonItem] = useState({ title: '', key: '' });
  const [showPostSermonSuggestions, setShowPostSermonSuggestions] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [monthCopyFeedback, setMonthCopyFeedback] = useState(false);
  const [selectedMonthFilter, setSelectedMonthFilter] = useState<string>('all');
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState<number | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportMonth, setExportMonth] = useState('');
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [saveFeedback, setSaveFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [playlistSchedule, setPlaylistSchedule] = useState<Schedule | null>(null);
  const suggestionRef = useRef<HTMLDivElement>(null);

  const [leaderIds, setLeaderIds] = useState<string[]>([]);
  const [vocalIds, setVocalIds] = useState<string[]>([]);
  const [instruments, setInstruments] = useState<Record<string, string>>({
    'Teclado': '',
    'Violão': '',
    'Guitarra': '',
    'Baixo': '',
    'Bateria': ''
  });

  const [tempSetlist, setTempSetlist] = useState<{title: string, key: string}[]>([{title: '', key: ''}]);
  const [draggedSongIdx, setDraggedSongIdx] = useState<number | null>(null);
  const [dragOverSongIdx, setDragOverSongIdx] = useState<number | null>(null);
  const setlistContainerRef = useRef<HTMLDivElement>(null);

  const instrumentIcons: Record<string, any> = {
    'Teclado': Piano,
    'Violão': Guitar,
    'Guitarra': Zap,
    'Baixo': Music,
    'Bateria': Drum
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (suggestionRef.current && !suggestionRef.current.contains(event.target as Node)) {
        setActiveSuggestionIdx(null);
        setShowPostSermonSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    (schedules || []).forEach(s => {
      if (s && s.date) {
        const [year, month] = s.date.split('-');
        months.add(`${year}-${month}`);
      }
    });
    return Array.from(months).sort().reverse();
  }, [schedules]);

  const filteredSchedules = useMemo(() => {
    const list = selectedMonthFilter === 'all' 
      ? (schedules || []) 
      : (schedules || []).filter(s => s && s.date && s.date.startsWith(selectedMonthFilter));
    return [...list].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [schedules, selectedMonthFilter]);

  const memberCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredSchedules.forEach(s => {
      if (s.members) {
        s.members.forEach(mId => {
          counts[mId] = (counts[mId] || 0) + 1;
        });
      }
    });
    return counts;
  }, [filteredSchedules]);

  const formatMonthLabel = (yearMonth: string) => {
    const [year, month] = yearMonth.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1, 1);
    const monthName = date.toLocaleDateString('pt-BR', { month: 'long' });
    return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} / ${year}`;
  };

  const toggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getScheduleText = (sch: Schedule) => {
    const dateStr = formatDateSafely(sch.date);
    const dayName = getDayOfWeek(sch.date);
    const leaderList = (sch.leaderIds || []).map(id => members.find(m => m.id === id)?.name).filter(Boolean);
    const leaders = leaderList.length > 0 ? leaderList.join(', ') : 'A definir';
    const vocalList = (sch.vocalIds || []).map(id => members.find(m => m.id === id)?.name).filter(Boolean);
    const vocals = vocalList.length > 0 ? vocalList.join(', ') : 'A definir';
    
    let text = `🗓️ *${dateStr}* - ${dayName} (${sch.serviceType})\n`;
    text += `🎤 Líder(es): ${leaders}\n`;
    text += `🗣️ Vocals: ${vocals}\n`;
    
    const instrumentRoles = ['Teclado', 'Violão', 'Guitarra', 'Baixo', 'Bateria'];
    const assignments = (sch.assignments || []).filter(a => instrumentRoles.includes(a.role));
    
    instrumentRoles.forEach(role => {
      const a = assignments.find(x => x.role === role);
      const member = members.find(m => m.id === a?.memberId);
      if (member) {
        let emoji = '🎸';
        if (role === 'Teclado') emoji = '🎹';
        if (role === 'Bateria') emoji = '🥁';
        text += `${emoji} ${role}: ${member.name}\n`;
      }
    });

    text += `🎶 *MÚSICAS:*\n`;
    if (sch.songs && sch.songs.length > 0) {
      sch.songs.forEach((songData, i) => {
        const sId = typeof songData === 'string' ? songData : songData.id;
        const sKey = typeof songData === 'string' ? '' : songData.key;
        const s = songs.find(x => x.id === sId || (x.title && x.title.toLowerCase() === sId?.toLowerCase()));
        if (s) {
          const displayKey = sKey || s.key;
          const rawLink = s.youtubeUrl || (s as any).link || (s as any).url;
          const trimmedLink = rawLink && typeof rawLink === 'string' ? rawLink.trim() : '';
          const validLink = trimmedLink ? (/^https?:\/\//i.test(trimmedLink) ? trimmedLink : `https://${trimmedLink}`) : null;

          text += `${i+1}. ${s.title}${displayKey ? ` (${displayKey})` : ''}\n`;
          if (validLink) {
            const icon = validLink.includes('youtu') ? '▶️' : '🔗';
            text += `   ${icon} ${validLink}\n`;
          }
        } else if (typeof songData === 'object' && (songData as any).title) {
          text += `${i+1}. ${(songData as any).title}${sKey ? ` (${sKey})` : ''}\n`;
        }
      });
    } else {
      text += `A definir\n`;
    }

    if (sch.observations) {
      text += `\n📝 _Obs: ${sch.observations}_`;
    }

    if (sch.postSermonSong) {
      const psId = typeof sch.postSermonSong === 'string' ? sch.postSermonSong : sch.postSermonSong.id;
      const psKey = typeof sch.postSermonSong === 'string' ? '' : sch.postSermonSong.key;
      const s = songs.find(x => x.id === psId || (x.title && x.title.toLowerCase() === psId?.toLowerCase()));
      if (s) {
        const rawLink = s.youtubeUrl || (s as any).link || (s as any).url;
        const trimmedLink = rawLink && typeof rawLink === 'string' ? rawLink.trim() : '';
        const validLink = trimmedLink ? (/^https?:\/\//i.test(trimmedLink) ? trimmedLink : `https://${trimmedLink}`) : null;

        text += `\n📖 *Música Pós-Pregação:* ${s.title}${psKey ? ` (${psKey})` : ''}`;
        if (validLink) {
          const icon = validLink.includes('youtu') ? '▶️' : '🔗';
          text += `\n   ${icon} ${validLink}`;
        }
      } else if (typeof sch.postSermonSong === 'string') {
        text += `\n📖 *Música Pós-Pregação:* ${sch.postSermonSong}`;
      }
    }

    return text;
  };

  const handleCopyMonthReport = async () => {
    let reportSchedules = [];
    
    if (isSelectionMode) {
      if (selectedIds.size === 0) {
        alert("Selecione ao menos uma escala para copiar.");
        return;
      }
      reportSchedules = filteredSchedules.filter(s => selectedIds.has(s.id));
    } else {
      if (filteredSchedules.length === 0) return;
      reportSchedules = filteredSchedules;
    }

    let title = "*ESCALAS DE LOUVOR* ⛪\n";
    if (selectedMonthFilter !== 'all' && !isSelectionMode) {
      title = `*ESCALAS DE ${formatMonthLabel(selectedMonthFilter).toUpperCase()}* ⛪\n`;
    }
    
    let fullReport = `${title}--------------------------\n\n`;
    
    reportSchedules.forEach((sch, idx) => {
      fullReport += getScheduleText(sch);
      if (idx < reportSchedules.length - 1) {
        fullReport += `\n--------------------------\n\n`;
      }
    });

    fullReport += `\n_Gerado pelo App Minist. Louvor Pibje_`;

    try {
      await navigator.clipboard.writeText(fullReport);
      setMonthCopyFeedback(true);
      setTimeout(() => {
        setMonthCopyFeedback(false);
        if (isSelectionMode) {
          setIsSelectionMode(false);
          setSelectedIds(new Set());
        }
      }, 3000);
    } catch (err) {
      console.error('Falha ao copiar relatório:', err);
    }
  };

  const handleExportExcel = () => {
    if (!exportMonth) {
      alert("Selecione um mês ou a opção de 'Todas as Escalas' para exportar.");
      return;
    }

    const schedulesToExport = exportMonth === 'all' 
      ? [...schedules].sort((a, b) => a.date.localeCompare(b.date))
      : schedules
          .filter(s => s.date.startsWith(exportMonth))
          .sort((a, b) => a.date.localeCompare(b.date));

    if (schedulesToExport.length === 0) {
      alert("Nenhuma escala encontrada.");
      return;
    }

    const data: any[][] = [];
    const headerRow = schedulesToExport.map(() => "ESCALA DE LOUVOR ⛪");
    data.push(headerRow);

    const dateRow = schedulesToExport.map(s => `🗓️ ${formatDateSafely(s.date)} - ${s.serviceType}`);
    data.push(dateRow);
    data.push(schedulesToExport.map(() => "")); 

    data.push(schedulesToExport.map(() => "EQUIPE:"));

    const roles = ['Líder', 'Vocals', 'Teclado', 'Violão', 'Guitarra', 'Baixo', 'Bateria'];
    roles.forEach(role => {
      const row = schedulesToExport.map(s => {
        if (role === 'Líder') {
          const names = (s.leaderIds || []).map(id => members.find(m => m.id === id)?.name).filter(Boolean).join(', ');
          return `🎤 Líder(es): ${names || '-'}`;
        }
        if (role === 'Vocals') {
          const names = (s.vocalIds || []).map(id => members.find(m => m.id === id)?.name).filter(Boolean).join(', ');
          return `👥 Vocals: ${names || '-'}`;
        }
        const assignment = (s.assignments || []).find(a => a.role === role);
        const name = members.find(m => m.id === assignment?.memberId)?.name || '-';
        let emoji = '🎸';
        if (role === 'Teclado') emoji = '🎹';
        if (role === 'Bateria') emoji = '🥁';
        return `${emoji} ${role}: ${name}`;
      });
      data.push(row);
    });

    data.push(schedulesToExport.map(() => "")); 

    data.push(schedulesToExport.map(() => "🎶 MÚSICAS:"));

    const maxSongs = Math.max(...schedulesToExport.map(s => s.songs?.length || 0), 1);
    for (let i = 0; i < maxSongs; i++) {
      const row = schedulesToExport.map(s => {
        const songData = s.songs?.[i];
        if (!songData) return i === 0 ? "A definir..." : "";
        
        const sId = typeof songData === 'string' ? songData : songData.id;
        const sKey = typeof songData === 'string' ? '' : songData.key;
        
        const song = songs.find(x => x.id === sId);
        const displayKey = sKey || song?.key;
        return `- ${song?.title || 'Música'}${displayKey ? ` (${displayKey})` : ''}`;
      });
      data.push(row);
    }

    // Add Observations to Excel
    data.push(schedulesToExport.map(() => ""));
    data.push(schedulesToExport.map(() => "📝 OBSERVAÇÕES:"));
    data.push(schedulesToExport.map(s => s.observations || "-"));

    const ws = XLSX.utils.aoa_to_sheet(data);
    const wscols = schedulesToExport.map(() => ({ wch: 45 }));
    ws['!cols'] = wscols;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Escalas");

    const fileName = exportMonth === 'all' ? `Escalas_Completo.xlsx` : `Escalas_${exportMonth}.xlsx`;
    XLSX.writeFile(wb, fileName);
    setShowExportModal(false);
  };

  const handleEdit = (sch: Schedule) => {
    if (!isAdmin) return;
    setEditingId(sch.id);
    setDate(sch.date);
    setServiceType(sch.serviceType);
    setObservations(sch.observations || '');
    
    if (sch.postSermonSong) {
      const psId = typeof sch.postSermonSong === 'string' ? sch.postSermonSong : sch.postSermonSong.id;
      const psKey = typeof sch.postSermonSong === 'string' ? '' : sch.postSermonSong.key;
      const s = songs.find(x => x.id === psId);
      if (s) {
        setPostSermonItem({ title: s.title, key: psKey || s.key || '' });
      } else if (typeof sch.postSermonSong === 'string') {
        setPostSermonItem({ title: sch.postSermonSong, key: '' });
      }
    } else {
      setPostSermonItem({ title: '', key: '' });
    }

    setLeaderIds(sch.leaderIds || []);
    setVocalIds(sch.vocalIds || []);
    
    const newInstruments: Record<string, string> = {
      'Teclado': '', 'Violão': '', 'Guitarra': '', 'Baixo': '', 'Bateria': ''
    };
    sch.assignments.forEach(a => {
      if (newInstruments.hasOwnProperty(a.role)) {
        newInstruments[a.role] = a.memberId;
      }
    });
    setInstruments(newInstruments);

    const currentSongs = (sch.songs || []).map(songData => {
      const sId = typeof songData === 'string' ? songData : songData.id;
      const sKey = typeof songData === 'string' ? '' : songData.key;
      const song = songs.find(s => s.id === sId || (s.title && s.title.toLowerCase() === sId?.toLowerCase()));
      const fallbackTitle = typeof songData === 'object' && (songData as any).title ? (songData as any).title : (typeof songData === 'string' ? songData : '');
      return { title: song?.title || fallbackTitle || '', key: sKey || song?.key || '' };
    });
    setTempSetlist(currentSongs.length > 0 ? currentSongs : [{title: '', key: ''}]);
    
    setIsAdding(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleLeader = (id: string) => {
    setLeaderIds(prev => {
        const isAlreadySelected = prev.includes(id);
        if (isAlreadySelected) return prev.filter(x => x !== id);
        setVocalIds(v => v.filter(vId => vId !== id));
        return [...prev, id];
    });
  };

  const toggleVocal = (id: string) => {
    setVocalIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const addSetlistItem = () => setTempSetlist([...tempSetlist, { title: '', key: '' }]);
  const removeSetlistItem = (index: number) => setTempSetlist(tempSetlist.filter((_, i) => i !== index));

  const moveSetlistItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= tempSetlist.length || fromIndex === toIndex) return;
    setTempSetlist(prev => {
      const newList = [...prev];
      const [moved] = newList.splice(fromIndex, 1);
      newList.splice(toIndex, 0, moved);
      return newList;
    });
    setActiveSuggestionIdx(null);
  };

  const handleTouchStart = (idx: number) => {
    setDraggedSongIdx(idx);
    setDragOverSongIdx(idx);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (draggedSongIdx === null || !setlistContainerRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const element = document.elementFromPoint(touch.clientX, touch.clientY);
    if (!element) return;
    const songRow = element.closest('[data-setlist-index]');
    if (songRow) {
      const targetIdx = Number(songRow.getAttribute('data-setlist-index'));
      if (!isNaN(targetIdx) && targetIdx !== dragOverSongIdx) {
        setDragOverSongIdx(targetIdx);
      }
    }
  };

  const handleTouchEnd = () => {
    if (draggedSongIdx !== null && dragOverSongIdx !== null && draggedSongIdx !== dragOverSongIdx) {
      moveSetlistItem(draggedSongIdx, dragOverSongIdx);
    }
    setDraggedSongIdx(null);
    setDragOverSongIdx(null);
  };
  
  const updateSetlistItem = (index: number, field: 'title' | 'key', value: string) => {
    const newList = [...tempSetlist];
    newList[index][field] = value;
    setTempSetlist(newList);
    
    if (field === 'title' && value.length > 0) {
      setActiveSuggestionIdx(index);
    } else if (field === 'title' && value.length === 0) {
      setActiveSuggestionIdx(null);
    }
  };

  const selectSongFromSuggestion = (index: number, song: Song) => {
    const newList = [...tempSetlist];
    newList[index].title = song.title;
    newList[index].key = song.key || '';
    setTempSetlist(newList);
    setActiveSuggestionIdx(null);
  };

  const handleCopyText = async (sch: Schedule) => {
    const text = getScheduleText(sch);
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback(sch.id);
      setTimeout(() => setCopyFeedback(null), 2000);
    } catch (err) {
      console.error('Falha ao copiar:', err);
    }
  };

  const toggleSongConfirm = (scheduleId: string, songId: string) => {
    if (!isAdmin) return;
    const current = schedules || [];
    const updated = current.map(s => {
      if (s.id !== scheduleId) return s;
      const updatedSongs = (s.songs || []).map(song => 
        song.id === songId ? { ...song, confirmed: !song.confirmed } : song
      );
      return { ...s, songs: updatedSongs };
    });
    setSchedules(updated);
    try { localStorage.setItem('louvor_schedules', JSON.stringify(updated)); } catch (e) {}
    if (onSaveToCloud) onSaveToCloud({ schedules: updated });
  };

  const toggleAssignmentConfirm = (scheduleId: string, memberId: string, role: string) => {
    if (!isAdmin) return;
    const current = schedules || [];
    const updated = current.map(s => {
      if (s.id !== scheduleId) return s;
      const updatedAssignments = (s.assignments || []).map(a => 
        (a.memberId === memberId && a.role === role) ? { ...a, confirmed: !a.confirmed } : a
      );
      return { ...s, assignments: updatedAssignments };
    });
    setSchedules(updated);
    try { localStorage.setItem('louvor_schedules', JSON.stringify(updated)); } catch (e) {}
    if (onSaveToCloud) onSaveToCloud({ schedules: updated });
  };

  const toggleAttendance = (scheduleId: string, memberId: string, role: string) => {
    if (!isAdmin) return;
    const current = schedules || [];
    const updated = current.map(s => {
      if (s.id !== scheduleId) return s;
      const updatedAssignments = (s.assignments || []).map(a => 
        (a.memberId === memberId && a.role === role) ? { ...a, present: !a.present } : a
      );
      return { ...s, assignments: updatedAssignments, attendanceMarked: true };
    });
    setSchedules(updated);
    try { localStorage.setItem('louvor_schedules', JSON.stringify(updated)); } catch (e) {}
    if (onSaveToCloud) onSaveToCloud({ schedules: updated });
  };

  const calculateProgress = (sch: Schedule) => {
    const totalItems = (sch.songs?.length || 0) + (sch.assignments?.length || 0);
    if (totalItems === 0) return 0;
    
    const confirmedSongs = (sch.songs || []).filter(s => s.confirmed).length;
    const confirmedAssignments = (sch.assignments || []).filter(a => a.confirmed || a.present).length;
    
    return Math.round(((confirmedSongs + confirmedAssignments) / totalItems) * 100);
  };

  const isDatePassed = (dateStr: string) => {
    if (!dateStr) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [year, month, day] = dateStr.split('-').map(Number);
    const scheduleDate = new Date(year, month - 1, day);
    return scheduleDate <= today;
  };

  const saveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!date || leaderIds.length === 0) {
      alert("Por favor, preencha a data e selecione ao menos um Líder.");
      return;
    }

    const finalSongs: ScheduleSong[] = [];
    const newSongsToRegister: Song[] = [];

    tempSetlist.forEach(item => {
      if (!item.title || !item.title.trim()) return;
      
      const searchTitle = item.title.toLowerCase().trim();
      const existingSong = songs.find(s => s.title && s.title.toLowerCase() === searchTitle);
      
      if (existingSong) {
        const existingSchedule = schedules.find(s => s.id === editingId);
        finalSongs.push({ 
          id: existingSong.id, 
          key: (item.key || existingSong.key || '').toUpperCase(),
          confirmed: editingId ? ((existingSchedule?.songs || []).find(sg => sg.id === existingSong.id)?.confirmed || false) : false
        });
      } else {
        const newId = generateShortId();
        const newSong: Song = { 
          id: newId, 
          title: item.title.trim(), 
          artist: 'Manual', 
          key: (item.key || '').toUpperCase(),
          status: SongStatus.PENDING,
          youtubeUrl: ''
        };
        newSongsToRegister.push(newSong);
        finalSongs.push({ 
          id: newId, 
          key: (item.key || '').toUpperCase(),
          confirmed: false
        });
      }
    });

    let finalSongsList = songs;
    if (newSongsToRegister.length > 0) {
      finalSongsList = [...finalSongsList, ...newSongsToRegister];
    }

    let finalPostSermonSong: ScheduleSong | undefined = undefined;
    if (postSermonItem.title && postSermonItem.title.trim()) {
      const searchTitle = postSermonItem.title.toLowerCase().trim();
      const existingSong = songs.find(s => s.title && s.title.toLowerCase() === searchTitle);
      
      if (existingSong) {
        finalPostSermonSong = {
          id: existingSong.id,
          key: (postSermonItem.key || existingSong.key || '').toUpperCase()
        };
      } else {
        const newId = generateShortId();
        const newSong: Song = {
          id: newId,
          title: postSermonItem.title.trim(),
          artist: 'Manual',
          key: (postSermonItem.key || '').toUpperCase(),
          status: SongStatus.PENDING,
          youtubeUrl: ''
        };
        finalSongsList = [...finalSongsList, newSong];
        finalPostSermonSong = {
          id: newId,
          key: (postSermonItem.key || '').toUpperCase()
        };
      }
    }

    if (finalSongsList !== songs) {
      setSongs(finalSongsList);
    }

    const filteredVocals = vocalIds.filter(vId => !leaderIds.includes(vId));

    const existingSchedule = editingId ? schedules.find(s => s.id === editingId) : null;
    const finalAssignments: ScheduleAssignment[] = [
      ...leaderIds.map(id => ({ 
        role: 'Ministro', 
        memberId: id,
        confirmed: editingId ? ((existingSchedule?.assignments || []).find(a => a.memberId === id && (a.role === 'Ministro' || a.role === 'Vocal Líder'))?.confirmed || false) : false
      })),
      ...filteredVocals.map(id => ({ 
        role: 'Vocal', 
        memberId: id,
        confirmed: editingId ? ((existingSchedule?.assignments || []).find(a => a.memberId === id && a.role === 'Vocal')?.confirmed || false) : false
      })),
      ...Object.entries(instruments).filter(([_, id]) => id !== '').map(([role, id]) => ({ 
        role, 
        memberId: id,
        confirmed: editingId ? ((existingSchedule?.assignments || []).find(a => a.memberId === id && a.role === role)?.confirmed || false) : false
      }))
    ];

    const allUniqueMemberIds = Array.from(new Set([
        ...leaderIds, 
        ...filteredVocals, 
        ...Object.values(instruments).filter(id => id !== '')
    ]));

    const scheduleData: Schedule = {
      id: editingId || generateShortId(),
      date,
      serviceType,
      members: allUniqueMemberIds,
      assignments: finalAssignments,
      songs: finalSongs,
      leaderIds,
      vocalIds: filteredVocals,
      confirmed: editingId ? schedules.find(s => s.id === editingId)?.confirmed : false,
      observations,
      postSermonSong: finalPostSermonSong
    };

    const currentList = schedules || [];
    let updatedList: Schedule[];
    if (editingId) {
      updatedList = currentList.map(s => s.id === editingId ? scheduleData : s);
    } else {
      updatedList = [scheduleData, ...currentList.filter(s => s.id !== scheduleData.id)].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }

    setSchedules(updatedList);
    try {
      localStorage.setItem('louvor_schedules', JSON.stringify(updatedList));
    } catch (e) {
      console.error('Erro ao salvar no localStorage:', e);
    }

    const savedMonth = date ? date.slice(0, 7) : '';
    if (savedMonth && selectedMonthFilter !== 'all' && selectedMonthFilter !== savedMonth) {
      setSelectedMonthFilter(savedMonth);
    }

    if (onSaveToCloud) {
      setSaveFeedback({ text: 'Sincronizando com a planilha Google...' });
      Promise.resolve(onSaveToCloud({ 
        schedules: updatedList,
        ...(finalSongsList !== songs ? { songs: finalSongsList } : {})
      })).then((res) => {
        if (res !== false) {
          setSaveFeedback({ text: 'Escala salva e sincronizada na planilha Google!' });
        } else {
          setSaveFeedback({
            text: isAdmin
              ? 'Escala salva neste aparelho! Não foi possível sincronizar com a planilha agora — o envio será tentado novamente automaticamente.'
              : 'Escala salva localmente (sem permissão de admin na nuvem)',
            isError: true
          });
        }
        setTimeout(() => setSaveFeedback(null), 5000);
      }).catch(() => {
        setSaveFeedback({
          text: 'Escala salva localmente (falha temporária de rede)',
          isError: true
        });
        setTimeout(() => setSaveFeedback(null), 5000);
      });
    } else {
      setSaveFeedback({ text: 'Escala salva com sucesso!' });
      setTimeout(() => setSaveFeedback(null), 3500);
    }

    setIsAdding(false);
    resetForm();
  };

  const resetForm = () => {
    setEditingId(null);
    setLeaderIds([]);
    setVocalIds([]);
    setInstruments({ 'Teclado': '', 'Violão': '', 'Guitarra': '', 'Baixo': '', 'Bateria': '' });
    setTempSetlist([{title: '', key: ''}]);
    setDraggedSongIdx(null);
    setDragOverSongIdx(null);
    setDate('');
    setObservations('');
    setPostSermonItem({ title: '', key: '' });
    setShowPostSermonSuggestions(false);
    setActiveSuggestionIdx(null);
  };

  const removeSchedule = (id: string) => {
    if (!isAdmin) return;
    if (window.confirm('Remover esta escala?')) {
      const currentList = schedules || [];
      const updatedList = currentList.filter(s => s.id !== id);
      setSchedules(updatedList);
      try {
        localStorage.setItem('louvor_schedules', JSON.stringify(updatedList));
      } catch (e) {
        console.error('Erro ao salvar no localStorage:', e);
      }
      if (onSaveToCloud) {
        onSaveToCloud({ schedules: updatedList });
      }
    }
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white">Escalas</h2>
          <p className="text-slate-500 dark:text-slate-400 font-medium">Gestão de louvor da igreja.</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          {isSelectionMode ? (
            <div className="flex gap-2 w-full md:w-auto">
               <button 
                onClick={handleCopyMonthReport}
                className="flex-1 md:flex-none px-6 py-3 bg-emerald-600 text-white font-black rounded-2xl shadow-lg flex items-center justify-center gap-2 text-[10px] uppercase tracking-widest hover:bg-emerald-700 transition-all cursor-pointer"
              >
                {monthCopyFeedback ? <Check size={18} /> : <MessageCircle size={18} />}
                COPIAR {selectedIds.size} SELECIONADAS
              </button>
              <button 
                onClick={() => { setIsSelectionMode(false); setSelectedIds(new Set()); }}
                className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-300 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-50 dark:hover:bg-slate-800 transition-all cursor-pointer"
              >
                CANCELAR
              </button>
            </div>
          ) : (
            <button 
              onClick={() => setIsSelectionMode(true)}
              className="flex-1 md:flex-none p-3 bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 border border-slate-200 dark:border-slate-800 rounded-2xl hover:bg-emerald-50 dark:hover:bg-slate-800 transition-all shadow-sm font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
              title="Selecionar escalas específicas para relatório"
            >
              <CheckSquare size={18} /> Selecionar Escalas
            </button>
          )}

          {!isSelectionMode && (
            <>
              <button 
                onClick={handleCopyMonthReport}
                disabled={filteredSchedules.length === 0}
                className={`flex-1 md:flex-none p-3 rounded-2xl transition-all shadow-sm flex items-center justify-center gap-2 font-black text-[10px] uppercase tracking-widest border cursor-pointer ${monthCopyFeedback ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 border-slate-200 dark:border-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-800'}`}
                title="Copiar todas as escalas visíveis para WhatsApp"
              >
                <MessageCircle size={18} /> Relatório Completo
              </button>
              <button 
                onClick={() => setShowExportModal(true)}
                className="p-3 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl transition-all shadow-sm cursor-pointer"
                title="Exportar para Excel"
              >
                <FileSpreadsheet size={20} />
              </button>
              <button 
                onClick={onSync}
                disabled={isSyncing}
                className="p-3 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-2xl transition-all disabled:opacity-50 cursor-pointer"
                title="Atualizar dados da nuvem"
              >
                <RefreshCw size={20} className={isSyncing ? 'animate-spin' : ''} />
              </button>
              {isAdmin && (
                <button 
                  onClick={() => {
                    if (isAdding) resetForm();
                    setIsAdding(!isAdding);
                  }}
                  className="flex-1 md:flex-none bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-2xl font-black flex items-center justify-center gap-2 transition-all shadow-lg text-[10px] uppercase tracking-widest cursor-pointer"
                >
                  {isAdding ? <X size={20} /> : <Plus size={20} />}
                  {isAdding ? 'CANCELAR' : 'NOVA ESCALA'}
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {saveFeedback && (
        <div className={`p-4 border text-xs font-bold rounded-2xl flex items-center gap-2 shadow-xs animate-in fade-in ${
          saveFeedback.isError
            ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
            : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
        }`}>
          <Check size={16} className={saveFeedback.isError ? 'text-amber-600 dark:text-amber-400 shrink-0' : 'text-emerald-600 dark:text-emerald-400 shrink-0'} />
          <span>{saveFeedback.text}</span>
        </div>
      )}

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[2.5rem] p-8 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-xl font-black text-slate-800 dark:text-white mb-2 uppercase tracking-tight flex items-center gap-2">
              <FileSpreadsheet className="text-emerald-600 dark:text-emerald-400" /> Exportar Excel
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 font-medium">Escolha o período para gerar o relatório lado a lado conforme referência.</p>
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-2">Selecione o Período</label>
                <select 
                  value={exportMonth}
                  onChange={(e) => setExportMonth(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-100 dark:border-slate-700 text-slate-900 dark:text-white focus:border-emerald-500 rounded-2xl py-4 px-6 outline-none font-bold cursor-pointer"
                >
                  <option value="" className="dark:bg-slate-900">Escolha um período...</option>
                  <option value="all" className="dark:bg-slate-900">TODAS AS ESCALAS (GERAL)</option>
                  {availableMonths.map(month => (
                    <option key={month} value={month} className="dark:bg-slate-900">{formatMonthLabel(month).toUpperCase()}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-2 pt-4">
                <button 
                  onClick={handleExportExcel}
                  disabled={!exportMonth}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black py-4 rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download size={20} /> GERAR EXCEL
                </button>
                <button onClick={() => setShowExportModal(false)} className="w-full text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest py-2 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer">Cancelar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      {!isAdding && schedules.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-start sm:items-center gap-4 animate-in fade-in duration-300 overflow-x-auto no-scrollbar transition-colors">
          <div className="flex items-center gap-2 text-slate-400 shrink-0">
            <Filter size={18} />
            <span className="text-[10px] font-black uppercase tracking-widest">Filtrar por Mês</span>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setSelectedMonthFilter('all')} className={`px-4 py-2 rounded-xl text-[10px] font-black transition-all border-2 whitespace-nowrap cursor-pointer ${selectedMonthFilter === 'all' ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500 dark:hover:border-emerald-400'}`}>TODAS</button>
            {availableMonths.map(month => (
              <button key={month} onClick={() => setSelectedMonthFilter(month)} className={`px-4 py-2 rounded-xl text-[10px] font-black transition-all border-2 whitespace-nowrap cursor-pointer ${selectedMonthFilter === month ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500 dark:hover:border-emerald-400'}`}>{formatMonthLabel(month).toUpperCase()}</button>
            ))}
          </div>
        </div>
      )}

      {/* Member Appearance Counts */}
      {isAdmin && schedules.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] border border-slate-100 dark:border-slate-800 shadow-sm animate-in fade-in slide-in-from-top-4 duration-500 transition-colors">
          <div className="flex items-center gap-3 mb-4">
            <div className="bg-emerald-100 dark:bg-emerald-950/60 p-2 rounded-lg text-emerald-600 dark:text-emerald-400">
              <Users size={20} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-tighter">Participações no Mês</h3>
              <p className="text-[10px] text-slate-400 dark:text-slate-400 font-bold uppercase tracking-widest">
                {selectedMonthFilter === 'all' ? 'Total Geral' : formatMonthLabel(selectedMonthFilter)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(members || [])
              .filter(m => m.isActive && (memberCounts[m.id] || 0) > 0)
              .sort((a, b) => (memberCounts[b.id] || 0) - (memberCounts[a.id] || 0))
              .map(m => (
                <div key={m.id} className="bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 px-3 py-1.5 rounded-xl flex items-center gap-2 group transition-all hover:border-emerald-200 dark:hover:border-slate-600">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-200">{m.name}</span>
                  <span className="bg-emerald-500 text-white text-[10px] font-black px-2 py-0.5 rounded-lg shadow-sm">
                    {memberCounts[m.id] || 0}
                  </span>
                </div>
              ))}
            {Object.keys(memberCounts).length === 0 && (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic">Nenhum membro escalado neste período.</p>
            )}
          </div>
        </div>
      )}

      {/* Add/Edit Form */}
      {isAdding && isAdmin && (
        <form onSubmit={saveSchedule} className="bg-white dark:bg-slate-900 p-8 rounded-[2.5rem] border-2 border-emerald-100 dark:border-slate-800 shadow-2xl space-y-8 animate-in zoom-in-95 duration-200 transition-colors">
          <h3 className="text-xl font-black text-emerald-800 dark:text-emerald-400 uppercase tracking-tighter">{editingId ? 'Editar Escala' : 'Criar Nova Escala'}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-300 ml-2">DATA DO EVENTO</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-6 py-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-emerald-500 outline-none font-bold dark:[color-scheme:dark]" required />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-300 ml-2">PERÍODO / TIPO</label>
              <select value={serviceType} onChange={(e) => setServiceType(e.target.value)} className="w-full px-6 py-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-emerald-500 outline-none font-bold cursor-pointer">
                <option className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">Domingo/semana</option>
                <option className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">Domingo (Noite)</option>
                <option className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">Domingo (Manhã)</option>
                <option className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">Quarta-feira</option>
                <option className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">Evento Especial</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="space-y-6">
              <h4 className="font-black text-slate-800 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 uppercase text-xs tracking-widest"><Mic2 size={16} className="text-emerald-600 dark:text-emerald-400" /> Equipe Ministerial</h4>
              <div className="space-y-4">
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <label className="block text-[10px] font-black text-emerald-700 dark:text-emerald-400 mb-2 uppercase">🎤 LÍDER(ES) / MINISTRO(S)</label>
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-1">
                    {(members || []).filter(m => m.isActive).map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleLeader(m.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-2 cursor-pointer ${leaderIds.includes(m.id) ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm font-black' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500 dark:hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-white'}`}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <label className="block text-[10px] font-black text-slate-700 dark:text-slate-300 mb-2 uppercase">🗣️ VOCALS (BACKING) - Exceto Ministros</label>
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-1">
                    {(members || []).filter(m => m.isActive && !leaderIds.includes(m.id)).map(m => (
                      <button 
                        key={m.id} 
                        type="button" 
                        onClick={() => toggleVocal(m.id)} 
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border-2 cursor-pointer ${vocalIds.includes(m.id) ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm font-black' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500 dark:hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-white'}`}
                      >
                        {m.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {Object.keys(instruments).map(role => {
                    const Icon = instrumentIcons[role] || Music;
                    return (
                      <div key={role} className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col gap-2">
                        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                          <Icon size={16} /><label className="block text-[10px] font-black uppercase tracking-widest">{role}</label>
                        </div>
                        <select 
                          value={instruments[role]} 
                          onChange={(e) => setInstruments(prev => ({...prev, [role]: e.target.value}))} 
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-xl px-3 py-2 text-xs font-bold outline-none text-slate-800 dark:text-slate-100 focus:border-emerald-500 dark:focus:border-emerald-400 cursor-pointer shadow-xs"
                        >
                          <option value="" className="bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400">Selecione...</option>
                          {(members || []).filter(m => m.isActive).map(m => (
                            <option key={m.id} value={m.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2 gap-1">
                <h4 className="font-black text-slate-800 dark:text-white flex items-center gap-2 uppercase text-xs tracking-widest">
                  <Music size={16} className="text-emerald-600 dark:text-emerald-400" /> Repertório
                </h4>
                {tempSetlist.length > 1 && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                    <GripVertical size={12} /> Pressione e arraste para reordenar
                  </span>
                )}
              </div>
              <div 
                ref={setlistContainerRef}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={handleTouchEnd}
                className="space-y-2.5"
              >
                {tempSetlist.map((item, idx) => {
                  const filteredSongs = songs.filter(s => item.title && s.title.toLowerCase().includes(item.title.toLowerCase())).slice(0, 5);
                  const isBeingDragged = draggedSongIdx === idx;
                  const isDragTarget = dragOverSongIdx === idx && draggedSongIdx !== idx;

                  return (
                    <div 
                      key={idx}
                      data-setlist-index={idx}
                      draggable={tempSetlist.length > 1}
                      onDragStart={(e) => {
                        setDraggedSongIdx(idx);
                        e.dataTransfer.setData('text/plain', idx.toString());
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggedSongIdx(null);
                        setDragOverSongIdx(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverSongIdx !== idx) setDragOverSongIdx(idx);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const from = draggedSongIdx !== null ? draggedSongIdx : parseInt(e.dataTransfer.getData('text/plain'), 10);
                        if (!isNaN(from) && from !== idx) {
                          moveSetlistItem(from, idx);
                        }
                        setDraggedSongIdx(null);
                        setDragOverSongIdx(null);
                      }}
                      className={`flex gap-1.5 sm:gap-2 items-center relative p-1 rounded-2xl transition-all duration-150 ${
                        isBeingDragged ? 'opacity-40 scale-[0.98] border border-dashed border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/20' : ''
                      } ${
                        isDragTarget ? 'ring-2 ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40' : ''
                      }`}
                    >
                      {/* Alça para Pressionar e Arrastar (Celular e Computador) */}
                      {tempSetlist.length > 1 ? (
                        <div 
                          onTouchStart={() => handleTouchStart(idx)}
                          className="p-2 -mr-1 text-slate-300 dark:text-slate-600 hover:text-emerald-600 dark:hover:text-emerald-400 active:text-emerald-600 cursor-grab active:cursor-grabbing transition-colors shrink-0 select-none touch-none"
                          title="Pressione e arraste para alterar a ordem"
                          style={{ touchAction: 'none' }}
                        >
                          <GripVertical size={18} />
                        </div>
                      ) : (
                        <div className="w-1 shrink-0" />
                      )}

                      {/* Campo da Música */}
                      <div className="flex-1 relative">
                        <input 
                          type="text" 
                          placeholder="Nome da Música" 
                          value={item.title} 
                          onChange={(e) => updateSetlistItem(idx, 'title', e.target.value)} 
                          onFocus={() => item.title && setActiveSuggestionIdx(idx)} 
                          className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl px-3 sm:px-4 py-3 font-bold text-sm outline-none focus:border-emerald-500 dark:focus:border-emerald-400" 
                        />
                        {activeSuggestionIdx === idx && filteredSongs.length > 0 && (
                          <div ref={suggestionRef} className="absolute z-50 left-0 right-0 top-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                            {filteredSongs.map((s) => (
                              <button key={s.id} type="button" onClick={() => selectSongFromSuggestion(idx, s)} className="w-full flex items-center justify-between px-4 py-3 hover:bg-emerald-50 dark:hover:bg-slate-700/60 transition-colors border-b last:border-0 border-slate-100 dark:border-slate-700 group cursor-pointer">
                                <div className="text-left">
                                  <p className="text-sm font-black text-slate-800 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300">{s.title}</p>
                                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase">{s.artist !== 'Manual' ? s.artist : 'Repertório'}</p>
                                </div>
                                <div className="bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-lg">{s.key}</div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Tom */}
                      <input 
                        type="text" 
                        placeholder="Tom" 
                        value={item.key} 
                        onChange={(e) => updateSetlistItem(idx, 'key', e.target.value)} 
                        className="w-14 sm:w-16 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-emerald-400 rounded-xl px-1.5 sm:px-2 py-3 font-black text-center text-xs uppercase outline-none focus:border-emerald-500 dark:focus:border-emerald-400" 
                      />

                      {/* Excluir da lista */}
                      <button 
                        type="button" 
                        onClick={() => removeSetlistItem(idx)} 
                        className="p-2.5 sm:p-3 text-slate-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 transition-colors cursor-pointer shrink-0"
                        title="Remover música do repertório"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })}
                <button type="button" onClick={addSetlistItem} className="w-full py-3 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl text-slate-500 dark:text-slate-300 font-bold text-xs hover:border-emerald-300 dark:hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all cursor-pointer">+ ADICIONAR MÚSICA</button>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-300 ml-2">OBSERVAÇÕES ADICIONAIS</label>
            <textarea 
              value={observations} 
              onChange={(e) => setObservations(e.target.value)} 
              placeholder="Ex: Trazer instrumentos extras, ensaio antes do culto, etc."
              className="w-full px-6 py-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 dark:focus:border-emerald-400 outline-none font-bold min-h-[100px] resize-none"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-300 ml-2">Música Pós-Pregação (Pedida durante o culto)</label>
            <div className="flex gap-2 items-start relative">
              <div className="flex-1 relative">
                <input 
                  type="text" 
                  placeholder="Nome da Música" 
                  value={postSermonItem.title} 
                  onChange={(e) => {
                    const val = e.target.value;
                    setPostSermonItem(prev => ({ ...prev, title: val }));
                    setShowPostSermonSuggestions(val.length > 0);
                  }}
                  onFocus={() => postSermonItem.title && setShowPostSermonSuggestions(true)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl px-4 py-3 font-bold text-sm outline-none focus:border-emerald-500 dark:focus:border-emerald-400" 
                />
                {showPostSermonSuggestions && (
                  <div ref={suggestionRef} className="absolute z-50 left-0 right-0 top-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    {songs
                      .filter(s => s.title && s.title.toLowerCase().includes(postSermonItem.title.toLowerCase()))
                      .slice(0, 5)
                      .map((s) => (
                        <button 
                          key={s.id} 
                          type="button" 
                          onClick={() => {
                            setPostSermonItem({ title: s.title, key: s.key || '' });
                            setShowPostSermonSuggestions(false);
                          }} 
                          className="w-full flex items-center justify-between px-4 py-3 hover:bg-emerald-50 dark:hover:bg-slate-700/60 transition-colors border-b last:border-0 border-slate-100 dark:border-slate-700 group cursor-pointer"
                        >
                          <div className="text-left">
                            <p className="text-sm font-black text-slate-800 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-300">{s.title}</p>
                            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase">{s.artist !== 'Manual' ? s.artist : 'Repertório'}</p>
                          </div>
                          <div className="bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-lg">{s.key}</div>
                        </button>
                      ))
                    }
                  </div>
                )}
              </div>
              <input 
                type="text" 
                placeholder="Tom" 
                value={postSermonItem.key} 
                onChange={(e) => setPostSermonItem(prev => ({ ...prev, key: e.target.value }))} 
                className="w-16 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-emerald-400 rounded-xl px-2 py-3 font-black text-center text-xs uppercase outline-none focus:border-emerald-500 dark:focus:border-emerald-400" 
              />
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-4">
            <button type="button" onClick={() => { setIsAdding(false); resetForm(); }} className="px-6 py-3 font-bold text-slate-400 hover:text-slate-600 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer">CANCELAR</button>
            <button type="submit" className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg hover:scale-[1.02] transition-all cursor-pointer">
              {editingId ? 'ATUALIZAR ESCALA' : 'PUBLICAR & SALVAR'}
            </button>
          </div>
        </form>
      )}

      {/* Grid of Schedules */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-20">
        {filteredSchedules.map((sch) => {
          const dateFormatted = formatDateSafely(sch.date);
          const dayName = getDayOfWeek(sch.date);
          const leaderNames = (sch.leaderIds || []).map(id => members.find(m => m.id === id)?.name).filter(Boolean);
          const vocalNames = (sch.vocalIds || []).map(id => members.find(m => m.id === id)?.name).filter(Boolean);
          const isCopied = copyFeedback === sch.id;
          const isSelected = selectedIds.has(sch.id);
          const progress = calculateProgress(sch);
          const isPassed = isDatePassed(sch.date);

          return (
            <div 
              key={sch.id} 
              onClick={() => isSelectionMode && toggleSelection(sch.id)}
              className={`
                bg-[#0b3d2e] text-white rounded-[2rem] p-6 shadow-xl relative overflow-hidden flex flex-col group border-4 transition-all
                ${isSelectionMode ? 'cursor-pointer hover:border-emerald-400' : 'border-white/10 hover:border-emerald-500/30'}
                ${isSelected ? 'border-emerald-500 scale-[0.98]' : ''}
                ${progress === 100 ? 'ring-4 ring-emerald-500/20' : ''}
              `}
            >
              {(progress === 100 || sch.confirmed) && (
                <div className="absolute -top-2 -right-2 bg-emerald-500 text-white p-4 rounded-bl-[2rem] z-20 shadow-lg animate-in fade-in zoom-in duration-300">
                  <CheckCircle2 size={24} />
                </div>
              )}

              {/* Progress Bar */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-white/5">
                <div 
                  className="h-full bg-emerald-500 transition-all duration-1000" 
                  style={{ width: `${progress}%` }}
                />
              </div>

              {isSelectionMode && (
                <div className={`absolute top-4 left-4 z-10 p-1.5 rounded-lg border-2 transition-all ${isSelected ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white/10 border-white/20 text-white/40'}`}>
                  {isSelected ? <Check size={20} /> : <Square size={20} />}
                </div>
              )}

              <div className="flex justify-between items-start mb-4">
                <div className={`flex items-center gap-3 transition-transform ${isSelectionMode ? 'translate-x-10' : ''}`}>
                  <div className="bg-white/10 p-2.5 rounded-xl"><CalendarIcon size={20} className="text-emerald-400" /></div>
                  <div>
                    <h3 className="font-black text-lg leading-tight uppercase tracking-tight">Escala de Louvor ⛪</h3>
                    <p className="text-emerald-300 text-[11px] font-bold uppercase tracking-widest">{dateFormatted} - {dayName} ({sch.serviceType})</p>
                  </div>
                </div>
                {!isSelectionMode && (
                  <div className="flex gap-1">
                    {(sch.songs && sch.songs.length > 0) && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setPlaylistSchedule(sch); }}
                        className="p-2 rounded-lg bg-red-600/90 hover:bg-red-600 text-white transition-all cursor-pointer"
                        title="Gerar playlist desta escala no YouTube"
                      >
                        <ListMusic size={16} />
                      </button>
                    )}
                    {onSendToHolyrics && (
                      <button
                        onClick={(e) => { e.stopPropagation(); onSendToHolyrics(sch.id); }}
                        className="p-2 rounded-lg bg-white/10 hover:bg-emerald-500 text-white transition-all"
                        title="Enviar músicas para o Holyrics"
                      >
                        <MonitorPlay size={16} />
                      </button>
                    )}
                    <button onClick={(e) => { e.stopPropagation(); handleCopyText(sch); }} className={`p-2 rounded-lg transition-all flex items-center gap-1 ${isCopied ? 'bg-emerald-500 text-white' : 'bg-white/10 hover:bg-emerald-500 text-white'}`} title="Copiar para WhatsApp">{isCopied ? <Check size={16} /> : <Copy size={16} />}{isCopied && <span className="text-[10px] font-black uppercase">Copiado!</span>}</button>
                    {isAdmin && (
                      <>
                        <button onClick={(e) => { e.stopPropagation(); handleEdit(sch); }} className="p-2 bg-white/10 rounded-lg hover:bg-blue-500 transition-all text-white" title="Editar Escala"><Edit2 size={16} /></button>
                        <button onClick={(e) => { e.stopPropagation(); removeSchedule(sch.id); }} className="p-2 bg-white/10 rounded-lg hover:bg-red-500 transition-all text-white"><Trash2 size={16} /></button>
                      </>
                    )}
                  </div>
                )}
              </div>
              
              <div className="space-y-3 mt-4 flex-1">
                {/* Progress Percentage */}
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400/70">Conclusão</span>
                  <span className="text-sm font-black text-emerald-400">{progress}%</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Mic2 size={18} className="text-emerald-400 shrink-0" />
                    <span className="text-sm font-medium">
                      <strong className="font-black uppercase text-[10px] tracking-widest text-emerald-200/60 block">Ministro(s):</strong> 
                      {leaderNames.join(', ') || 'A definir'}
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="flex gap-1">
                      {(sch.leaderIds || []).map(id => {
                        const assignment = (sch.assignments || []).find(a => a.memberId === id && (a.role === 'Ministro' || a.role === 'Vocal Líder'));
                        const roleName = assignment?.role || 'Ministro';
                        const isConfirmed = assignment?.confirmed || assignment?.present;
                        return (
                          <button 
                            key={id}
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              if (isPassed) {
                                toggleAttendance(sch.id, id, roleName);
                              } else {
                                toggleAssignmentConfirm(sch.id, id, roleName);
                              }
                            }}
                            className={`p-1 transition-all ${isConfirmed ? 'text-emerald-400' : 'text-white/20 hover:text-white/40'}`}
                            title={`Confirmar/Marcar presença de ${members.find(m => m.id === id)?.name}`}
                          >
                            <UserCheck size={14} strokeWidth={3} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <MessageSquare size={18} className="text-emerald-400 shrink-0 mt-1" />
                    <span className="text-sm font-medium">
                      <strong className="font-black uppercase text-[10px] tracking-widest text-emerald-200/60 block">Vocais:</strong> 
                      {vocalNames.join(', ') || 'A definir'}
                    </span>
                  </div>
                  {isAdmin && (
                    <div className="flex gap-1 flex-wrap justify-end max-w-[100px]">
                      {sch.vocalIds?.map(id => {
                        const assignment = (sch.assignments || []).find(a => a.memberId === id && a.role === 'Vocal');
                        const isConfirmed = assignment?.confirmed || assignment?.present;
                        return (
                          <button 
                            key={id}
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              if (isPassed) {
                                toggleAttendance(sch.id, id, 'Vocal');
                              } else {
                                toggleAssignmentConfirm(sch.id, id, 'Vocal');
                              }
                            }}
                            className={`p-1 transition-all ${isConfirmed ? 'text-emerald-400' : 'text-white/20 hover:text-white/40'}`}
                            title={`Confirmar/Marcar presença de ${members.find(m => m.id === id)?.name}`}
                          >
                            <UserCheck size={14} strokeWidth={3} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {(sch.assignments || []).filter(a => !['Vocal Líder', 'Ministro', 'Vocal'].includes(a.role)).map((a, i) => {
                  const m = members.find(x => x.id === a.memberId);
                  const Icon = instrumentIcons[a.role] || Music;
                  return (
                    <div key={i} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Icon size={18} className="text-emerald-400 shrink-0" />
                        <span className="text-sm font-medium">
                          <strong className="font-black uppercase text-[10px] tracking-widest text-emerald-200/60 block">{a.role}:</strong> 
                          {m?.name || 'A definir'}
                        </span>
                      </div>
                      {isAdmin && a.memberId && (
                        <button 
                          onClick={(e) => { 
                            e.stopPropagation(); 
                            if (isPassed) {
                              toggleAttendance(sch.id, a.memberId, a.role);
                            } else {
                              toggleAssignmentConfirm(sch.id, a.memberId, a.role);
                            }
                          }}
                          className={`p-1 transition-all ${a.confirmed || a.present ? 'text-emerald-400' : 'text-white/20 hover:text-white/40'}`}
                          title={`Confirmar/Marcar presença de ${m?.name}`}
                        >
                          <UserCheck size={14} strokeWidth={3} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              
              {sch.observations && (
                <div className="mt-6 pt-4 border-t border-white/5">
                  <div className="flex items-start gap-3">
                    <MessageSquare size={18} className="text-emerald-400 shrink-0 mt-1" />
                    <div className="space-y-1">
                      <strong className="font-black uppercase text-[10px] tracking-widest text-emerald-200/60 block">Observações:</strong>
                      <p className="text-sm text-emerald-50/80 leading-relaxed italic">
                        "{sch.observations}"
                      </p>
                    </div>
                  </div>
                </div>
              )}
              
              <div className="mt-6 pt-4 border-t border-white/5">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400"><Music size={14} /> Músicas do Dia</h4>
                  {!isSelectionMode && (sch.songs || []).length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setPlaylistSchedule(sch); }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-black uppercase tracking-wider transition-all shadow-sm cursor-pointer"
                      title="Abrir sequência de músicas da escala no YouTube"
                    >
                      <ListMusic size={12} />
                      <span>Playlist</span>
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {(sch.songs || []).length > 0 ? (sch.songs || []).map((songData, i) => {
                    const sId = typeof songData === 'string' ? songData : songData.id;
                    const sKey = typeof songData === 'string' ? '' : songData.key;
                    const s = songs.find(x => x.id === sId);
                    const displayKey = sKey || s?.key;
                    const isConfirmed = typeof songData !== 'string' && songData.confirmed;

                    return (
                      <div key={i} className="flex justify-between items-center bg-white/5 px-3 py-2 rounded-xl text-xs group/song">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold opacity-90">{i+1}. {s?.title || 'Música Desconhecida'}</span>
                          {displayKey && <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-black uppercase">{displayKey}</span>}
                          {s?.youtubeUrl && (
                            <a
                              href={s.youtubeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-emerald-300/80 hover:text-emerald-200 transition-colors p-0.5 inline-flex items-center"
                              title="Abrir link da música"
                            >
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                        {isAdmin && (
                          <button 
                            onClick={(e) => { e.stopPropagation(); toggleSongConfirm(sch.id, sId); }}
                            className={`p-1 transition-all ${isConfirmed ? 'text-emerald-400' : 'text-white/20 hover:text-white/40'}`}
                            title="Confirmar execução da música"
                          >
                            <Check size={14} strokeWidth={3} />
                          </button>
                        )}
                      </div>
                    );
                  }) : (<p className="text-xs text-white/30 italic">A definir</p>)}
                </div>
              </div>

              {sch.postSermonSong && (
                <div className="mt-4 pt-4 border-t border-white/5">
                  <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400 mb-2">
                    <Music size={14} /> Música Pós-Pregação
                  </h4>
                  <div className="bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 rounded-xl text-xs flex justify-between items-center group/ps">
                    <div className="flex items-center gap-2">
                       <span className="font-bold text-emerald-100">
                        {(() => {
                          const psId = typeof sch.postSermonSong === 'string' ? sch.postSermonSong : sch.postSermonSong.id;
                          const psKey = typeof sch.postSermonSong === 'string' ? '' : sch.postSermonSong.key;
                          const s = songs.find(x => x.id === psId || (x.title && x.title.toLowerCase() === psId?.toLowerCase()));
                          return s ? `${s.title}${psKey ? ` (${psKey})` : ''}` : (typeof sch.postSermonSong === 'string' ? sch.postSermonSong : 'Música Desconhecida');
                        })()}
                      </span>
                      {(() => {
                        const psId = typeof sch.postSermonSong === 'string' ? sch.postSermonSong : sch.postSermonSong.id;
                        const s = songs.find(x => x.id === psId || (x.title && x.title.toLowerCase() === psId?.toLowerCase()));
                        return s?.youtubeUrl ? (
                          <a
                            href={s.youtubeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-emerald-300/80 hover:text-emerald-200 transition-colors p-0.5 inline-flex items-center"
                            title="Abrir link da música"
                          >
                            <ExternalLink size={12} />
                          </a>
                        ) : null;
                      })()}
                    </div>
                  </div>
                </div>
              )}

                  {isAdmin && isPassed && (
                <button 
                  onClick={(e) => { 
                    e.stopPropagation(); 
                    const isConcluding = !sch.confirmed;
                    const current = schedules || [];
                    const updated = current.map(s => {
                      if (s.id !== sch.id) return s;
                      return { ...s, confirmed: isConcluding };
                    });
                    setSchedules(updated);
                    try { localStorage.setItem('louvor_schedules', JSON.stringify(updated)); } catch (err) {}
                    if (onSaveToCloud) onSaveToCloud({ schedules: updated });
                  }}
                  className={`mt-6 w-full py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 transition-all shadow-lg ${sch.confirmed ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-white/10 text-white/60 hover:bg-white/20 border border-white/10'}`}
                >
                  {sch.confirmed ? <CheckCircle2 size={18} /> : <UserCheck size={18} />}
                  {sch.confirmed ? 'Concluído' : 'Concluir Escala'}
                </button>
              )}
            </div>
          );
        })}
        {filteredSchedules.length === 0 && !isAdding && (
          <div className="col-span-full py-20 text-center bg-white dark:bg-slate-900 rounded-[3rem] border-2 border-dashed border-slate-100 dark:border-slate-800">
            <CalendarIcon size={40} className="text-slate-200 dark:text-slate-700 mx-auto mb-4" />
            <p className="text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest text-xs">Nenhuma escala para este período</p>
          </div>
        )}
      </div>

      {playlistSchedule && (
        <PlaylistModal
          isOpen={Boolean(playlistSchedule)}
          onClose={() => setPlaylistSchedule(null)}
          songs={songs}
          title={`Playlist — ${formatDateSafely(playlistSchedule.date)}`}
          subtitle={`${getDayOfWeek(playlistSchedule.date)} (${playlistSchedule.serviceType}) • Sequência pronta para abrir no YouTube.`}
          initialTab="order"
          defaultFilter="all"
          shareHeader={`▶️ *Playlist da Escala — ${formatDateSafely(playlistSchedule.date)} (${playlistSchedule.serviceType})*`}
          initialItems={(playlistSchedule.songs || []).map((songData): InitialPlaylistSong => {
            const sId = typeof songData === 'string' ? songData : songData.id;
            const sKey = typeof songData === 'string' ? '' : songData.key;
            const fallbackTitle = typeof songData === 'object' ? (songData as any).title : songData;
            return { id: sId, key: sKey || undefined, titleFallback: fallbackTitle };
          })}
          postSermonSong={
            playlistSchedule.postSermonSong
              ? {
                  id:
                    typeof playlistSchedule.postSermonSong === 'string'
                      ? playlistSchedule.postSermonSong
                      : playlistSchedule.postSermonSong.id,
                  key:
                    typeof playlistSchedule.postSermonSong === 'string'
                      ? undefined
                      : playlistSchedule.postSermonSong.key || undefined,
                  titleFallback:
                    typeof playlistSchedule.postSermonSong === 'string'
                      ? playlistSchedule.postSermonSong
                      : undefined
                }
              : null
          }
        />
      )}
    </div>
  );
};