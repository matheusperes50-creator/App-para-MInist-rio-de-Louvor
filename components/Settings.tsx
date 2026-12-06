import React, { useState, useRef } from 'react';
import { 
  Database, 
  RefreshCw, 
  Download, 
  Upload, 
  Cloud, 
  CheckCircle2, 
  AlertCircle, 
  Key, 
  Check, 
  Copy, 
  Share2, 
  Link2, 
  FileSpreadsheet, 
  RotateCcw, 
  Settings as SettingsIcon,
  ShieldCheck,
  CalendarCheck,
  Users,
  Music,
  CalendarDays,
  Sun,
  Moon,
  Smartphone
} from 'lucide-react';
import { Member, Song, Schedule, AttendanceEvent } from '../types';
import { useTheme } from '../themeContext';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsProps {
  onSync: (forceReplace?: boolean) => Promise<void>;
  isSyncing: boolean;
  syncStatus: 'idle' | 'success' | 'error';
  syncErrorMessage?: string | null;
  cloudCharCount?: number;
  hasFetchedFromCloud: boolean;
  members: Member[];
  songs: Song[];
  schedules: Schedule[];
  attendanceEvents: AttendanceEvent[];
  isAdmin: boolean;
  onExportBackup: () => void;
  onImportBackup: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onRestoreDefaults: () => Promise<void>;
  restoreFeedback: string | null;
}

const MULTI_CELL_APPS_SCRIPT = `function doGet(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var lastRow = Math.max(sheet.getLastRow(), 1);
  var values = sheet.getRange(1, 1, lastRow, 1).getValues();
  var fullText = '';
  for (var i = 0; i < values.length; i++) {
    if (values[i][0]) fullText += String(values[i][0]);
  }
  if (!fullText) fullText = '{}';
  return ContentService
    .createTextOutput(fullText)
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var content = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '';
  if (!content) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', error: 'Payload vazio' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  try {
    var parsed = JSON.parse(content);
    if (parsed && Array.isArray(parsed.chunks)) {
      content = parsed.chunks.join('');
    }
  } catch (err) {}

  var CHUNK_SIZE = 45000;
  var chunks = [];
  for (var i = 0; i < content.length; i += CHUNK_SIZE) {
    chunks.push([content.slice(i, i + CHUNK_SIZE)]);
  }
  if (chunks.length === 0) chunks.push(['{}']);

  var oldLastRow = sheet.getLastRow();
  if (oldLastRow > chunks.length) {
    sheet.getRange(chunks.length + 1, 1, oldLastRow - chunks.length, 1).clearContent();
  }
  sheet.getRange(1, 1, chunks.length, 1).setValues(chunks);

  return ContentService.createTextOutput('Sucesso')
    .setMimeType(ContentService.MimeType.TEXT);
}`;

export const Settings: React.FC<SettingsProps> = ({
  onSync,
  isSyncing,
  syncStatus,
  syncErrorMessage,
  cloudCharCount = 0,
  hasFetchedFromCloud,
  members = [],
  songs = [],
  schedules = [],
  attendanceEvents = [],
  isAdmin,
  onExportBackup,
  onImportBackup,
  onRestoreDefaults,
  restoreFeedback
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showMultiCellScript, setShowMultiCellScript] = useState(false);
  
  // Alteração de senha admin
  const [showPassChange, setShowPassChange] = useState(false);
  const [newAdminPass, setNewAdminPass] = useState('');
  const [passFeedback, setPassFeedback] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const getDirectAttendanceUrl = () => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}?view=presenca`;
  };

  const handleCopyDirectLink = async () => {
    const url = getDirectAttendanceUrl();
    try {
      await navigator.clipboard.writeText(url);
      showToast('🔗 Link direto copiado! Cole no WhatsApp para os participantes confirmarem presença.');
    } catch {
      showToast(`Link: ${url}`);
    }
  };

  const handleShareDirectLink = async () => {
    const url = getDirectAttendanceUrl();
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Confirmação de Presença - Ministério de Louvor',
          text: 'Olá equipe! Por favor, confirmem as datas em que podem servir:',
          url
        });
      } catch (err) {}
    } else {
      handleCopyDirectLink();
    }
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newAdminPass.length === 4) {
      localStorage.setItem('louvor_admin_password', newAdminPass);
      setPassFeedback('Senha alterada com sucesso!');
      setNewAdminPass('');
      setTimeout(() => {
        setPassFeedback(null);
        setShowPassChange(false);
      }, 2500);
    }
  };

  const { isDark, toggleTheme, setTheme } = useTheme();

  return (
    <div className="space-y-8 pb-16 max-w-4xl mx-auto animate-in fade-in duration-300">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-slate-700 animate-in slide-in-from-bottom-5">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 md:p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-xs transition-colors">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-sm border border-emerald-200/50 dark:border-emerald-800/50">
            <SettingsIcon size={28} />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Configurações do Sistema
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Aparência do aplicativo, gestão de dados, sincronização com a planilha Google e cópias de segurança
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className={`px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border flex items-center gap-2 ${
            hasFetchedFromCloud 
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' 
              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
          }`}>
            <Cloud size={14} />
            {hasFetchedFromCloud ? 'Planilha Conectada' : 'Modo Offline'}
          </span>
        </div>
      </div>

      {restoreFeedback && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 shadow-xs">
          <CheckCircle2 size={16} /> {restoreFeedback}
        </div>
      )}

      {/* SEÇÃO 0: APARÊNCIA E MODO NOTURNO (TELA ESCURA) */}
      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 dark:border-slate-800 shadow-xs space-y-6 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
              isDark ? 'bg-amber-400/20 text-amber-400' : 'bg-amber-50 text-amber-600'
            }`}>
              {isDark ? <Moon size={20} /> : <Sun size={20} />}
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                Aparência & Modo Noturno (Tela Escura)
              </h2>
              <p className="text-xs text-slate-400 dark:text-slate-400">
                Alterne entre o tema claro e o tema escuro confortável para os cultos e ensaios
              </p>
            </div>
          </div>

          <button
            onClick={toggleTheme}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 border transition-all cursor-pointer shadow-xs self-start sm:self-auto ${
              isDark 
                ? 'bg-slate-800 text-amber-300 border-slate-700 hover:bg-slate-700' 
                : 'bg-slate-900 text-white border-slate-800 hover:bg-black'
            }`}
          >
            {isDark ? <Sun size={15} className="text-amber-400" /> : <Moon size={15} className="text-slate-300" />}
            <span>{isDark ? 'Alternar p/ Claro' : 'Alternar p/ Noturno'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div 
            onClick={() => setTheme('light')}
            className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between gap-3 ${
              !isDark 
                ? 'border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20 shadow-xs' 
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 shadow-xs">
                <Sun size={20} className="text-amber-500" />
              </div>
              <div>
                <span className="font-black text-sm text-slate-900 dark:text-white block">Modo Claro</span>
                <span className="text-xs text-slate-400">Fundo claro padrão</span>
              </div>
            </div>
            {!isDark && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                <Check size={12} /> Ativo
              </span>
            )}
          </div>

          <div 
            onClick={() => setTheme('dark')}
            className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between gap-3 ${
              isDark 
                ? 'border-emerald-500 bg-slate-800/80 ring-2 ring-emerald-500/20 shadow-xs' 
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-amber-300 shrink-0 shadow-xs">
                <Moon size={20} className="text-amber-300" />
              </div>
              <div>
                <span className="font-black text-sm text-slate-900 dark:text-white block">Modo Noturno (Escuro)</span>
                <span className="text-xs text-slate-400">Tela escura e descansada</span>
              </div>
            </div>
            {isDark && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                <Check size={12} /> Ativo
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SEÇÃO 0.5: ATALHO NO CELULAR & INSTALAÇÃO (PWA) */}
      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Smartphone size={20} />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                Instalar no aparelho (Tela de Início)
              </h2>
              <p className="text-xs text-slate-400 dark:text-slate-400">
                Abra o Louvor PIBJE em tela cheia como um aplicativo nativo, sem barras do navegador.
              </p>
            </div>
          </div>

          <div className="self-start sm:self-auto">
            <PWAInstallButton />
          </div>
        </div>
      </div>

      {/* SEÇÃO 1: BANCO DE DADOS & PLANILHA GOOGLE */}
      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 dark:border-slate-800 shadow-xs space-y-6 transition-colors">
        <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
            <FileSpreadsheet size={20} />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              Banco de Dados Google Sheets
            </h2>
            <p className="text-xs text-slate-400 dark:text-slate-400">
              Sincronização em tempo real com a planilha mestre do ministério
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
            <Users size={16} className="mx-auto text-emerald-600 dark:text-emerald-400 mb-1" />
            <span className="text-xl font-black text-slate-900 dark:text-white block">{members.length}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Integrantes</span>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
            <Music size={16} className="mx-auto text-emerald-600 dark:text-emerald-400 mb-1" />
            <span className="text-xl font-black text-slate-900 dark:text-white block">{songs.length}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Músicas</span>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
            <CalendarDays size={16} className="mx-auto text-emerald-600 dark:text-emerald-400 mb-1" />
            <span className="text-xl font-black text-slate-900 dark:text-white block">{schedules.length}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Escalas</span>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
            <CalendarCheck size={16} className="mx-auto text-emerald-600 dark:text-emerald-400 mb-1" />
            <span className="text-xl font-black text-slate-900 dark:text-white block">{attendanceEvents.length}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Enquetes</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            onClick={() => onSync(false)}
            disabled={isSyncing}
            className="flex-1 py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider rounded-2xl transition-all shadow-md shadow-emerald-900/10 flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw size={16} className={isSyncing ? 'animate-spin' : ''} />
            Recarregar Planilha Oficial
          </button>

          <button
            onClick={() => {
              if (window.confirm('Deseja recarregar a planilha descartando rascunhos não salvos?')) {
                onSync(true);
              }
            }}
            disabled={isSyncing}
            className="py-3.5 px-5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Database size={16} className="text-slate-500 dark:text-slate-400" />
            Forçar Restauração da Planilha
          </button>
        </div>

        {syncStatus === 'error' && syncErrorMessage && (
          <div className="p-4 bg-rose-50 dark:bg-rose-950/40 rounded-2xl border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2.5">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div>
              <p className="font-bold">Falha ao sincronizar com a planilha</p>
              <p className="text-[11px] opacity-90 mt-0.5">{syncErrorMessage}</p>
            </div>
          </div>
        )}

        {cloudCharCount > 0 && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Tamanho compactado atual: {cloudCharCount.toLocaleString('pt-BR')} caracteres
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {cloudCharCount <= 45000
                  ? `Cabe em 1 célula (sobram ${(50000 - cloudCharCount).toLocaleString('pt-BR')} caracteres livres).`
                  : `Será dividido automaticamente em ${Math.ceil(cloudCharCount / 45000)} células consecutivas (A1..A${Math.ceil(cloudCharCount / 45000)}).`}
              </p>
            </div>
            {isAdmin && (
              <button
                onClick={() => setShowMultiCellScript(!showMultiCellScript)}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] font-bold text-emerald-700 dark:text-emerald-400 cursor-pointer shrink-0 transition-colors"
              >
                {showMultiCellScript ? 'Ocultar Script Multi-Célula' : 'Script Multi-Célula (A1, A2, A3...)'}
              </button>
            )}
          </div>
        )}

        {isAdmin && showMultiCellScript && (
          <div className="p-4 bg-slate-900 text-slate-100 rounded-2xl border border-slate-700 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="font-bold text-emerald-300">
                Código Google Apps Script para dividir automaticamente entre células (A1, A2, A3...)
              </p>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(MULTI_CELL_APPS_SCRIPT);
                    showToast('Código Apps Script copiado! Cole em Extensões > Apps Script na planilha.');
                  } catch {
                    showToast('Selecione e copie o código abaixo manualmente.');
                  }
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl flex items-center gap-1.5 text-[11px] cursor-pointer self-start sm:self-auto"
              >
                <Copy size={13} /> Copiar Código
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Na sua planilha do Google, abra <strong>Extensões &gt; Apps Script</strong>, substitua o código por este e clique em <strong>Implantar &gt; Gerenciar implantações &gt; Editar &gt; Nova versão</strong>. Todos os dados antigos e novos continuam unidos e visíveis normalmente no aplicativo.
            </p>
            <pre className="bg-slate-950 p-3 rounded-xl border border-slate-800 overflow-x-auto text-[10px] font-mono text-emerald-200 leading-relaxed max-h-56">
              {MULTI_CELL_APPS_SCRIPT}
            </pre>
          </div>
        )}

        <div className="p-4 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-100 dark:border-emerald-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-1">
          <p className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
            Histórico Automático do Google Sheets
          </p>
          <p>
            O Google Sheets salva o histórico completo de todas as alterações feitas. Se você precisar reverter alterações antigas na planilha, basta abrir sua planilha no Google Drive e clicar em <strong>Arquivo &gt; Histórico de versões</strong> (<kbd className="bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px]">Ctrl + Alt + Shift + H</kbd>).
          </p>
        </div>
      </div>

      {/* SEÇÃO 2: BACKUP E RESTAURAÇÃO EM ARQUIVO (JSON) */}
      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 dark:border-slate-800 shadow-xs space-y-6 transition-colors">
        <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center">
            <Download size={20} />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              Cópias de Segurança (Backup Local)
            </h2>
            <p className="text-xs text-slate-400">
              Salve ou restaure seus dados diretamente em arquivos JSON no seu computador
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-1">Exportar Backup</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Baixa um arquivo com todos os integrantes, repertório, escalas e presenças salvas.
              </p>
            </div>
            <button
              onClick={onExportBackup}
              className="w-full py-3 px-4 bg-slate-900 hover:bg-black dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download size={14} />
              Baixar Arquivo JSON
            </button>
          </div>

          <div className="p-5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-col justify-between space-y-4">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-1">Restaurar Backup</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Envie um arquivo JSON salvo anteriormente para restaurar todas as informações no aplicativo.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={onImportBackup}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3 px-4 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload size={14} className="text-emerald-600 dark:text-emerald-400" />
                Carregar Arquivo JSON
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SEÇÃO 3: LINK DIRETO DA ENQUETE DE PRESENÇA */}
      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4 transition-colors">
        <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <Link2 size={20} />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              Link Direto da Presença para os Participantes
            </h2>
            <p className="text-xs text-slate-400">
              Compartilhe com a equipe no WhatsApp para votarem sem precisar de senha
            </p>
          </div>
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="font-mono text-xs text-slate-600 dark:text-slate-300 truncate bg-white dark:bg-slate-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 flex-1">
            {getDirectAttendanceUrl()}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleCopyDirectLink}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Copy size={14} /> Copiar Link
            </button>
            <button
              onClick={handleShareDirectLink}
              className="p-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl transition-all shadow-xs cursor-pointer"
              title="Compartilhar"
            >
              <Share2 size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* SEÇÃO 4: SENHA DE ADMINISTRADOR */}
      {isAdmin && (
        <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4 transition-colors">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                <Key size={20} />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Senha do Administrador
                </h2>
                <p className="text-xs text-slate-400">
                  Código PIN de 4 dígitos para acesso às funções administrativas
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowPassChange(!showPassChange)}
              className="text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
            >
              {showPassChange ? 'Fechar' : 'Alterar Senha'}
            </button>
          </div>

          {showPassChange && (
            <form onSubmit={handleChangePassword} className="space-y-4 pt-2 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value.replace(/\D/g, ''))}
                  placeholder="Nova senha (4 dígitos)"
                  className="bg-slate-50 dark:bg-slate-800 border-2 border-slate-100 dark:border-slate-700 focus:border-emerald-500 rounded-xl py-3 px-4 font-bold text-sm tracking-widest text-slate-900 dark:text-white outline-none flex-1"
                />
                <button
                  type="submit"
                  disabled={newAdminPass.length < 4}
                  className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  Salvar Nova Senha
                </button>
              </div>
              {passFeedback && (
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <Check size={14} /> {passFeedback}
                </p>
              )}
            </form>
          )}
        </div>
      )}

      {/* SEÇÃO 5: RESTAURAÇÃO DE EMERGÊNCIA */}
      {isAdmin && (
        <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 dark:border-slate-800 shadow-xs space-y-4 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <RotateCcw size={18} className="text-rose-500" />
                Restauração de Emergência (Dados Padrão PIBJE)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Restaura os dados originais cadastrados de integrantes, repertório e escalas
              </p>
            </div>

            <button
              onClick={() => {
                if (window.confirm('Atenção: Deseja restaurar os dados originais do Ministério PIBJE? Essa ação substituirá os dados locais atuais.')) {
                  onRestoreDefaults();
                }
              }}
              className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold uppercase tracking-wider transition-all self-start sm:self-auto cursor-pointer"
            >
              Restaurar Padrão PIBJE
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
