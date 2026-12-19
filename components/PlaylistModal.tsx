import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Song, SongStatus } from '../types';
import {
  X,
  Search,
  Youtube,
  Play,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Trash2,
  Check,
  Copy,
  Share2,
  Music,
  AlertCircle,
  ListMusic,
  Plus,
  ExternalLink
} from 'lucide-react';
import { extractYoutubeVideoId } from '../services/songDetector';

export interface PlaylistItemEntry {
  uid: string;
  songId: string;
  title: string;
  artist?: string;
  key?: string;
  youtubeUrl?: string;
  videoId: string | null;
  label?: string;
}

export interface InitialPlaylistSong {
  id: string;
  titleFallback?: string;
  key?: string;
  label?: string;
}

interface PlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  songs: Song[];
  title?: string;
  subtitle?: string;
  initialItems?: InitialPlaylistSong[];
  initialTab?: 'select' | 'order';
  defaultFilter?: 'all' | 'repertoire' | 'new';
  postSermonSong?: InitialPlaylistSong | null;
  shareHeader?: string;
}

const YOUTUBE_PLAYLIST_LIMIT = 50;

const getThumbnail = (videoId: string | null): string | null => {
  return videoId ? `https://img.youtube.com/vi/${videoId}/mqdefault.jpg` : null;
};

const copyTextWithFallback = async (text: string): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

export const buildYoutubePlaylistUrl = (videoIds: string[]): string => {
  const valid = videoIds.filter(Boolean).slice(0, YOUTUBE_PLAYLIST_LIMIT);
  if (valid.length === 0) return '';
  return `https://www.youtube.com/watch_videos?video_ids=${valid.join(',')}`;
};

let uidCounter = 0;
const nextUid = () => `pl-${Date.now()}-${++uidCounter}`;

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  isOpen,
  onClose,
  songs = [],
  title = 'Criar Playlist no YouTube',
  subtitle = 'Selecione as músicas e organize a sequência antes de abrir no YouTube.',
  initialItems,
  initialTab = 'select',
  defaultFilter = 'all',
  postSermonSong = null,
  shareHeader
}) => {
  const [selectedItems, setSelectedItems] = useState<PlaylistItemEntry[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterScope, setFilterScope] = useState<'all' | 'repertoire' | 'new'>(defaultFilter);
  const [activeTab, setActiveTab] = useState<'select' | 'order'>(initialTab);
  const [copyState, setCopyState] = useState<'idle' | 'link' | 'share'>('idle');
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [includePostSermon, setIncludePostSermon] = useState(false);
  const orderContainerRef = useRef<HTMLDivElement>(null);

  const findSong = (idOrTitle: string) => {
    const clean = (idOrTitle || '').trim().toLowerCase();
    return songs.find(
      s => s.id === idOrTitle || (s.title && s.title.toLowerCase() === clean)
    );
  };

  const toEntry = (item: InitialPlaylistSong): PlaylistItemEntry => {
    const found = findSong(item.id);
    const youtubeUrl = found?.youtubeUrl?.trim() || '';
    const videoId = extractYoutubeVideoId(youtubeUrl);
    return {
      uid: nextUid(),
      songId: found?.id || item.id,
      title: found?.title || item.titleFallback || 'Música sem título',
      artist: found?.artist && found.artist !== 'Manual' ? found.artist : undefined,
      key: item.key || found?.key || undefined,
      youtubeUrl: youtubeUrl || undefined,
      videoId,
      label: item.label
    };
  };

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSearchTerm('');
      setFilterScope(defaultFilter);
      setActiveTab(initialTab);
      setCopyState('idle');
      setDraggedIdx(null);
      setDragOverIdx(null);
      setIncludePostSermon(false);

      if (initialItems && initialItems.length > 0) {
        setSelectedItems(initialItems.map(toEntry));
      } else {
        setSelectedItems([]);
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const resolvedPostSermon = useMemo(() => {
    if (!postSermonSong) return null;
    return toEntry({ ...postSermonSong, label: 'Pós-Pregação' });
  }, [postSermonSong, songs]);

  const handleTogglePostSermon = () => {
    if (!resolvedPostSermon) return;
    if (includePostSermon) {
      setIncludePostSermon(false);
      setSelectedItems(prev => prev.filter(item => item.label !== 'Pós-Pregação'));
    } else {
      setIncludePostSermon(true);
      setSelectedItems(prev => {
        if (prev.some(item => item.label === 'Pós-Pregação')) return prev;
        return [...prev, { ...resolvedPostSermon, uid: nextUid() }];
      });
    }
  };

  const catalogSongs = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return [...songs]
      .filter(s => {
        if (filterScope === 'repertoire' && s.status === SongStatus.PENDING) return false;
        if (filterScope === 'new' && s.status !== SongStatus.PENDING) return false;
        if (!term) return true;
        return (
          (s.title || '').toLowerCase().includes(term) ||
          (s.artist || '').toLowerCase().includes(term)
        );
      })
      .map(s => ({
        song: s,
        videoId: extractYoutubeVideoId(s.youtubeUrl)
      }))
      .sort((a, b) => {
        // Songs with YouTube links first
        if (Boolean(a.videoId) !== Boolean(b.videoId)) return a.videoId ? -1 : 1;
        return (a.song.title || '').localeCompare(b.song.title || '', 'pt-BR', { sensitivity: 'base' });
      });
  }, [songs, searchTerm, filterScope]);

  const selectedCountMap = useMemo(() => {
    const map = new Map<string, number>();
    selectedItems.forEach((item, idx) => {
      if (!map.has(item.songId)) {
        map.set(item.songId, idx + 1);
      }
    });
    return map;
  }, [selectedItems]);

  const validVideoItems = useMemo(
    () => selectedItems.filter(item => Boolean(item.videoId)),
    [selectedItems]
  );

  const missingVideoItems = useMemo(
    () => selectedItems.filter(item => !item.videoId),
    [selectedItems]
  );

  const videoIds = useMemo(
    () => validVideoItems.map(item => item.videoId as string),
    [validVideoItems]
  );

  const playlistUrl = useMemo(() => buildYoutubePlaylistUrl(videoIds), [videoIds]);
  const exceedsLimit = videoIds.length > YOUTUBE_PLAYLIST_LIMIT;

  const toggleCatalogSong = (song: Song, videoId: string | null) => {
    if (!videoId) return;
    setSelectedItems(prev => {
      const existingIdx = prev.findIndex(item => item.songId === song.id && item.label !== 'Pós-Pregação');
      if (existingIdx >= 0) {
        return prev.filter((_, i) => i !== existingIdx);
      }
      return [
        ...prev,
        {
          uid: nextUid(),
          songId: song.id,
          title: song.title,
          artist: song.artist && song.artist !== 'Manual' ? song.artist : undefined,
          key: song.key || undefined,
          youtubeUrl: song.youtubeUrl?.trim() || undefined,
          videoId
        }
      ];
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedItems(prev => {
      const existingIds = new Set(prev.map(i => i.songId));
      const additions: PlaylistItemEntry[] = [];
      for (const { song, videoId } of catalogSongs) {
        if (!videoId || existingIds.has(song.id)) continue;
        additions.push({
          uid: nextUid(),
          songId: song.id,
          title: song.title,
          artist: song.artist && song.artist !== 'Manual' ? song.artist : undefined,
          key: song.key || undefined,
          youtubeUrl: song.youtubeUrl?.trim() || undefined,
          videoId
        });
      }
      return [...prev, ...additions];
    });
  };

  const handleClearSelection = () => {
    setSelectedItems([]);
    setIncludePostSermon(false);
  };

  const removeItem = (uid: string) => {
    setSelectedItems(prev => {
      const target = prev.find(i => i.uid === uid);
      if (target?.label === 'Pós-Pregação') {
        setIncludePostSermon(false);
      }
      return prev.filter(i => i.uid !== uid);
    });
  };

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= selectedItems.length || fromIndex === toIndex) return;
    setSelectedItems(prev => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
  };

  const handleTouchStart = (idx: number) => {
    setDraggedIdx(idx);
    setDragOverIdx(idx);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (draggedIdx === null || !orderContainerRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    if (!el) return;
    const row = el.closest('[data-playlist-index]');
    if (row) {
      const targetIdx = Number(row.getAttribute('data-playlist-index'));
      if (!isNaN(targetIdx) && targetIdx !== dragOverIdx) {
        setDragOverIdx(targetIdx);
      }
    }
  };

  const handleTouchEnd = () => {
    if (draggedIdx !== null && dragOverIdx !== null && draggedIdx !== dragOverIdx) {
      moveItem(draggedIdx, dragOverIdx);
    }
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleCopyLink = async () => {
    if (!playlistUrl) return;
    const ok = await copyTextWithFallback(playlistUrl);
    if (ok) {
      setCopyState('link');
      setTimeout(() => setCopyState(prev => (prev === 'link' ? 'idle' : prev)), 2500);
    }
  };

  const buildShareMessage = () => {
    const header = shareHeader || `▶️ *${title}*`;
    let text = `${header}\n`;
    text += `--------------------------\n`;
    const listToInclude = validVideoItems.slice(0, YOUTUBE_PLAYLIST_LIMIT);
    listToInclude.forEach((item, idx) => {
      const keyPart = item.key ? ` (${item.key})` : '';
      const labelPart = item.label ? ` [${item.label}]` : '';
      text += `${idx + 1}. ${item.title}${keyPart}${labelPart}\n`;
    });
    text += `\n🎧 *Ouvir sequência no YouTube:*\n${playlistUrl}`;
    return text;
  };

  const handleSharePlaylist = async () => {
    if (!playlistUrl) return;
    const message = buildShareMessage();
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title,
          text: message
        });
        setCopyState('share');
        setTimeout(() => setCopyState(prev => (prev === 'share' ? 'idle' : prev)), 2500);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    const ok = await copyTextWithFallback(message);
    if (ok) {
      setCopyState('share');
      setTimeout(() => setCopyState(prev => (prev === 'share' ? 'idle' : prev)), 2500);
    }
  };

  if (!isOpen) return null;

  const selectableFilteredCount = catalogSongs.filter(c => Boolean(c.videoId)).length;

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-2 pt-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[1.75rem] sm:rounded-[2.5rem] w-full max-w-5xl max-h-[94dvh] sm:max-h-[92vh] h-[94dvh] lg:h-[88vh] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header (pinned) */}
        <div className="px-4 sm:px-8 py-3 sm:pt-6 sm:pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-red-600 text-white shadow-lg shadow-red-600/20 shrink-0">
              <ListMusic size={18} className="sm:w-[22px] sm:h-[22px]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-xl font-black text-slate-900 dark:text-white tracking-tight leading-tight truncate">
                {title}
              </h3>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 leading-snug">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable wrapper on mobile so keyboard never hides song list; fixed split columns on desktop */}
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* Top Action Bar (moved from bottom to top for mobile usability) */}
          <div className="px-3 sm:px-8 py-2.5 sm:py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 shrink-0 space-y-2">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {playlistUrl ? (
                <a
                  href={playlistUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm:order-2 flex-1 py-2.5 sm:py-3 px-4 sm:px-6 rounded-xl sm:rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-[11px] sm:text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition-all cursor-pointer"
                >
                  <Youtube size={16} />
                  <span className="truncate">Abrir Playlist no YouTube ({Math.min(validVideoItems.length, YOUTUBE_PLAYLIST_LIMIT)})</span>
                  <ExternalLink size={13} className="opacity-80 shrink-0" />
                </a>
              ) : (
                <div className="sm:order-2 flex-1 py-2.5 sm:py-3 px-4 sm:px-6 rounded-xl sm:rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-400 font-black text-[11px] sm:text-xs uppercase tracking-widest flex items-center justify-center gap-2 cursor-not-allowed">
                  <Play size={15} />
                  <span className="truncate">Selecione músicas com YouTube</span>
                </div>
              )}

              <div className="sm:order-1 flex gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  disabled={!playlistUrl}
                  className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 sm:py-3 rounded-xl sm:rounded-2xl border font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    copyState === 'link'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-400'
                  }`}
                  title="Copiar link da playlist do YouTube"
                >
                  {copyState === 'link' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copyState === 'link' ? 'Copiado!' : 'Copiar Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSharePlaylist}
                  disabled={!playlistUrl}
                  className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 sm:py-3 rounded-xl sm:rounded-2xl border font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    copyState === 'share'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                  }`}
                  title="Compartilhar lista e link da playlist"
                >
                  {copyState === 'share' ? <Check size={14} /> : <Share2 size={14} />}
                  <span>{copyState === 'share' ? 'Pronto!' : 'Compartilhar'}</span>
                </button>
              </div>
            </div>

            <p className="hidden sm:block text-[10px] text-slate-400 dark:text-slate-500 font-medium">
              Ao abrir, o YouTube reproduz automaticamente a sequência escolhida. Para salvar na sua conta, toque em <strong className="text-slate-500 dark:text-slate-400">Salvar</strong> dentro do próprio YouTube.
            </p>
          </div>

          {/* Mobile Tabs */}
          <div className="flex lg:hidden px-3 pt-2.5 gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('select')}
              className={`flex-1 py-2 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'select'
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              <Plus size={14} /> Selecionar
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('order')}
              className={`flex-1 py-2 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'order'
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              <ListMusic size={14} /> Sequência ({validVideoItems.length})
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-2 lg:min-h-0">
            {/* Left Panel: Song Selector */}
            <div
              className={`${
                activeTab === 'select' ? 'flex' : 'hidden lg:flex'
              } flex-col lg:min-h-0 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-slate-800 lg:overflow-hidden`}
            >
              <div className="p-3 sm:p-4 lg:p-5 space-y-2.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-400">
                    1. Selecionar Músicas
                  </h4>
                  <button
                    type="button"
                    onClick={handleSelectAllFiltered}
                    disabled={selectableFilteredCount === 0}
                    className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    Adicionar todas ({selectableFilteredCount})
                  </button>
                </div>

                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar por título ou artista..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-medium outline-none focus:border-emerald-500 transition-colors"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label="Limpar busca"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="flex gap-1.5 flex-wrap">
                  {([
                    { key: 'all', label: 'Todas' },
                    { key: 'repertoire', label: 'Repertório' },
                    { key: 'new', label: 'Novas Músicas' }
                  ] as const).map(opt => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setFilterScope(opt.key)}
                      className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                        filterScope === opt.key
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:flex-1 lg:overflow-y-auto p-3 sm:p-4 space-y-1.5 pb-6">
                {catalogSongs.length === 0 ? (
                  <div className="py-10 text-center text-slate-400 space-y-2">
                    <Music size={30} className="mx-auto opacity-40" />
                    <p className="text-xs font-bold uppercase tracking-wider">Nenhuma música encontrada</p>
                    {filterScope !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setFilterScope('all')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wider border border-emerald-200 dark:border-emerald-800 cursor-pointer"
                      >
                        Buscar em todas as músicas
                      </button>
                    )}
                  </div>
                ) : (
                  catalogSongs.map(({ song, videoId }) => {
                    const thumb = getThumbnail(videoId);
                    const orderNumber = selectedCountMap.get(song.id);
                    const isSelected = orderNumber !== undefined;
                    const disabled = !videoId;

                    return (
                      <button
                        key={song.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleCatalogSong(song, videoId)}
                        className={`w-full text-left flex items-center gap-3 p-2 rounded-2xl border transition-all ${
                          disabled
                            ? 'opacity-50 cursor-not-allowed bg-slate-50/60 dark:bg-slate-800/30 border-slate-100 dark:border-slate-800'
                            : isSelected
                            ? 'cursor-pointer bg-red-50/80 dark:bg-red-950/30 border-red-300 dark:border-red-700/70 shadow-xs'
                            : 'cursor-pointer bg-white dark:bg-slate-800/60 border-slate-100 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="w-12 h-8 rounded-lg overflow-hidden shrink-0 bg-slate-900 relative flex items-center justify-center">
                          {thumb ? (
                            <img src={thumb} alt={song.title} className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <Music size={14} className="text-slate-500" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-black text-slate-800 dark:text-white leading-snug truncate">
                            {song.title}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            {song.artist && song.artist !== 'Manual' && (
                              <span className="text-[10px] font-bold text-slate-400 truncate max-w-[140px]">
                                {song.artist}
                              </span>
                            )}
                            {song.key && (
                              <span className="text-[9px] font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded">
                                {song.key}
                              </span>
                            )}
                            {disabled && (
                              <span className="text-[9px] font-black uppercase text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded">
                                Sem YouTube
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-[11px] font-black transition-all ${
                            disabled
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                              : isSelected
                              ? 'bg-red-600 text-white shadow-sm'
                              : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'
                          }`}
                        >
                          {disabled ? '—' : isSelected ? orderNumber : <Plus size={14} />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Panel: Sequence Organizer */}
            <div
              className={`${
                activeTab === 'order' ? 'flex' : 'hidden lg:flex'
              } flex-col lg:min-h-0 lg:overflow-hidden bg-slate-50/50 dark:bg-slate-950/30`}
            >
              <div className="p-3 sm:p-4 lg:p-5 space-y-2.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    2. Sequência da Playlist ({validVideoItems.length}
                    {exceedsLimit ? ` / máx. ${YOUTUBE_PLAYLIST_LIMIT}` : ''})
                  </h4>
                  {selectedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="text-[10px] font-black uppercase tracking-wider text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                    >
                      Limpar tudo
                    </button>
                  )}
                </div>

                {resolvedPostSermon && (
                  <button
                    type="button"
                    onClick={handleTogglePostSermon}
                    disabled={!resolvedPostSermon.videoId}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                      !resolvedPostSermon.videoId
                        ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        : includePostSermon
                        ? 'cursor-pointer bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                        : 'cursor-pointer bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          includePostSermon
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {includePostSermon && <Check size={11} strokeWidth={3} />}
                      </div>
                      <span className="text-[11px] font-bold truncate">
                        Incluir Pós-Pregação: <strong className="font-black">{resolvedPostSermon.title}</strong>
                      </span>
                    </div>
                    {!resolvedPostSermon.videoId && (
                      <span className="text-[9px] font-black uppercase text-amber-600 shrink-0">Sem YouTube</span>
                    )}
                  </button>
                )}

                {missingVideoItems.length > 0 && (
                  <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300">
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                    <p className="text-[11px] font-semibold leading-snug">
                      {missingVideoItems.length === 1
                        ? `Sem link do YouTube (não entrará na playlist): ${missingVideoItems[0].title}.`
                        : `${missingVideoItems.length} músicas sem link do YouTube (não entrarão na playlist): ${missingVideoItems.map(i => i.title).join(', ')}.`}
                    </p>
                  </div>
                )}

                {exceedsLimit && (
                  <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300">
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                    <p className="text-[11px] font-semibold leading-snug">
                      O YouTube permite até {YOUTUBE_PLAYLIST_LIMIT} vídeos por link de playlist automática. Serão enviadas as {YOUTUBE_PLAYLIST_LIMIT} primeiras da sequência.
                    </p>
                  </div>
                )}
              </div>

              <div
                ref={orderContainerRef}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                className="lg:flex-1 lg:overflow-y-auto p-3 sm:p-4 space-y-2 pb-6"
              >
                {selectedItems.length === 0 ? (
                  <div className="min-h-[180px] flex flex-col items-center justify-center text-center px-6 py-10 text-slate-400">
                    <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3">
                      <Youtube size={28} className="text-slate-300 dark:text-slate-600" />
                    </div>
                    <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Nenhuma música selecionada
                    </p>
                    <p className="text-[11px] font-medium mt-1 max-w-xs">
                      Toque nas músicas para montar sua sequência e depois organize a ordem antes de enviar para o YouTube.
                    </p>
                  </div>
                ) : (
                  selectedItems.map((item, idx) => {
                    const thumb = getThumbnail(item.videoId);
                    const hasVideo = Boolean(item.videoId);
                    const validRank = hasVideo
                      ? selectedItems.slice(0, idx + 1).filter(x => Boolean(x.videoId)).length
                      : null;
                    const isOverLimit = validRank !== null && validRank > YOUTUBE_PLAYLIST_LIMIT;

                    return (
                      <div
                        key={item.uid}
                        data-playlist-index={idx}
                        draggable
                        onDragStart={() => setDraggedIdx(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverIdx !== idx) setDragOverIdx(idx);
                        }}
                        onDragEnd={() => {
                          if (draggedIdx !== null && dragOverIdx !== null && draggedIdx !== dragOverIdx) {
                            moveItem(draggedIdx, dragOverIdx);
                          }
                          setDraggedIdx(null);
                          setDragOverIdx(null);
                        }}
                        className={`flex items-center gap-2 p-2 rounded-2xl border transition-all bg-white dark:bg-slate-900 ${
                          dragOverIdx === idx && draggedIdx !== idx
                            ? 'border-red-500 ring-2 ring-red-500/20 scale-[1.01]'
                            : !hasVideo
                            ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 opacity-80'
                            : isOverLimit
                            ? 'border-red-200 dark:border-red-800/60 opacity-60'
                            : 'border-slate-200/80 dark:border-slate-800 shadow-xs'
                        }`}
                      >
                        <div
                          onTouchStart={() => handleTouchStart(idx)}
                          className="text-slate-300 dark:text-slate-600 hover:text-slate-500 cursor-grab active:cursor-grabbing p-1 touch-none shrink-0"
                          title="Arrastar para reordenar"
                        >
                          <GripVertical size={16} />
                        </div>

                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0 ${
                            !hasVideo
                              ? 'bg-amber-200/80 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {idx + 1}
                        </div>

                        <div className="w-11 h-7 rounded-md overflow-hidden shrink-0 bg-slate-900 flex items-center justify-center relative">
                          {thumb ? (
                            <img src={thumb} alt={item.title} className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <Music size={12} className="text-slate-400" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black text-slate-800 dark:text-white leading-snug truncate">
                              {item.title}
                            </span>
                            {item.key && (
                              <span className="text-[9px] font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded shrink-0">
                                {item.key}
                              </span>
                            )}
                            {item.label && (
                              <span className="text-[9px] font-black uppercase text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded shrink-0">
                                {item.label}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-bold text-slate-400 truncate">
                            {hasVideo
                              ? isOverLimit
                                ? 'Acima do limite de 50 vídeos'
                                : item.artist || 'YouTube'
                              : 'Sem link do YouTube cadastrado'}
                          </p>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveItem(idx, idx - 1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25 cursor-pointer transition-colors"
                            title="Subir na sequência"
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(idx, idx + 1)}
                            disabled={idx === selectedItems.length - 1}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25 cursor-pointer transition-colors"
                            title="Descer na sequência"
                          >
                            <ArrowDown size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(item.uid)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer transition-colors"
                            title="Remover da playlist"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}

                <p className="sm:hidden text-[10px] text-center text-slate-400 dark:text-slate-500 font-medium pt-3">
                  Ao abrir, o YouTube reproduz a sequência automaticamente. Para salvar na sua conta, toque em <strong className="text-slate-500 dark:text-slate-400">Salvar</strong> no próprio YouTube.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
