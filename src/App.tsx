/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  Settings,
  Rss,
  Globe,
  RefreshCw,
  Send,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Cpu,
  ExternalLink,
  Mail,
  Plus,
  Check,
  Play,
  Pause,
  List,
  History,
  Search,
  BookOpen,
  MessageSquare,
  Sparkles,
  ToggleLeft,
  X
} from 'lucide-react';
import { DatabaseSchema, NoticeItem, NoticeSource, NotificationSettings, AppConfig } from './types';

export default function App() {
  const [db, setDb] = useState<DatabaseSchema | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isFetchingNow, setIsFetchingNow] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'notices' | 'sources' | 'settings' | 'logs' | 'emails'>('notices');
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Notice specific loading states
  const [summarizingId, setSummarizingId] = useState<string | null>(null);
  const [notifyingId, setNotifyingId] = useState<string | null>(null);

  // Add Source Form states
  const [showAddSource, setShowAddSource] = useState<boolean>(false);
  const [newSourceName, setNewSourceName] = useState<string>('');
  const [newSourceUrl, setNewSourceUrl] = useState<string>('');
  const [newSourceType, setNewSourceType] = useState<'rss' | 'html_scrape'>('rss');
  const [newSourceSelector, setNewSourceSelector] = useState<string>('');

  // Local settings editor
  const [editedSettings, setEditedSettings] = useState<NotificationSettings | null>(null);
  const [editedInterval, setEditedInterval] = useState<number>(30);
  const [editedAutoFetch, setEditedAutoFetch] = useState<boolean>(true);

  // Telegram updates helper states
  const [isCheckingTelegram, setIsCheckingTelegram] = useState<boolean>(false);
  const [telegramChats, setTelegramChats] = useState<any[]>([]);
  const [telegramError, setTelegramError] = useState<string | null>(null);

  // Toast notifications
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const checkTelegramUpdates = async (token: string) => {
    if (!token) {
      showToast('먼저 텔레그램 Bot Token을 입력해 주세요.', 'error');
      return;
    }
    setIsCheckingTelegram(true);
    setTelegramError(null);
    setTelegramChats([]);
    try {
      const res = await fetch('/api/telegram/get-updates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ token })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '봇 메시지 조회에 실패했습니다.');
      }
      if (data.chats && data.chats.length > 0) {
        setTelegramChats(data.chats);
        showToast(`최근 대화 기록 ${data.chats.length}건을 찾았습니다!`, 'success');
      } else {
        setTelegramChats([]);
        setTelegramError(`봇으로 들어온 연동 제어 메시지가 없습니다.\n\n⚠️ 확인 방법:\n1. 텔레그램 앱에서 봇 이름(@성남시청알리미 등)으로 검색합니다.\n2. 대화방에 진입하여 반드시 [시작] 혹은 '/start', 또는 '안녕'과 같은 자유 메시지를 전송하세요.\n3. 그 후 다시 아래의 '내 Chat ID 조회' 버튼을 눌러주세요.`);
      }
    } catch (err: any) {
      console.error(err);
      setTelegramError(err.message || '오류가 발생했습니다. Bot Token이 정확한지 확인해 주세요.');
      showToast('메시지 확인 중 오류 발생', 'error');
    } finally {
      setIsCheckingTelegram(false);
    }
  };

  // Fetch complete DB state from server
  const fetchDbState = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch('/api/db');
      if (res.ok) {
        const data = await res.json();
        setDb(data);
        if (data.settings) {
          setEditedSettings(data.settings);
        }
        if (data.config) {
          setEditedInterval(data.config.intervalMinutes);
          setEditedAutoFetch(data.config.autoFetchEnabled);
        }
      } else {
        showToast('데이터베이스 상태를 불러오지 못했습니다.', 'error');
      }
    } catch (err) {
      console.error(err);
      showToast('서버 연결 및 데이터 동기화 실패', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDbState();
    
    // Poll logs and updates silently every 8 seconds
    const interval = setInterval(() => {
      fetchDbState(true);
    }, 8000);
    
    return () => clearInterval(interval);
  }, []);

  // Sync settings helper
  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editedSettings) return;

    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editedSettings)
      });
      if (res.ok) {
        const data = await res.json();
        setDb(prev => prev ? { ...prev, settings: data.settings } : prev);
        showToast('알림 채널 설정이 정상적으로 저장되었습니다.', 'success');
      } else {
        showToast('설정 저장 중 오류가 발생했습니다.', 'error');
      }
    } catch (err) {
      showToast('설정 저장 실패', 'error');
    }
  };

  // Sync configs helper
  const handleSaveConfig = async (updatedAutoFetch?: boolean, updatedInterval?: number) => {
    const nextAutoFetch = updatedAutoFetch !== undefined ? updatedAutoFetch : editedAutoFetch;
    const nextInterval = updatedInterval !== undefined ? updatedInterval : editedInterval;

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          intervalMinutes: nextInterval,
          autoFetchEnabled: nextAutoFetch
        })
      });
      if (res.ok) {
        const data = await res.json();
        setDb(prev => prev ? { ...prev, config: data.config } : prev);
        setEditedAutoFetch(data.config.autoFetchEnabled);
        setEditedInterval(data.config.intervalMinutes);
        showToast('스케줄러 환경 설정이 적용되었습니다.', 'success');
      }
    } catch (err) {
      showToast('스케줄러 환경 설정 변경 실패', 'error');
    }
  };

  // Add Notice Source
  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSourceName || !newSourceUrl) {
      showToast('수집처 이름과 주소를 기입해 주세요.', 'error');
      return;
    }

    const payload: NoticeSource = {
      id: 'custom_' + Math.random().toString(36).substring(2, 9),
      name: newSourceName,
      url: newSourceUrl,
      type: newSourceType,
      selector: newSourceType === 'html_scrape' ? newSourceSelector : undefined,
      enabled: true
    };

    try {
      const res = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        setDb(prev => prev ? { ...prev, sources: data.sources } : prev);
        showToast(`${newSourceName} 수집 대상 채널 추가 성공!`, 'success');
        // Reset state
        setNewSourceName('');
        setNewSourceUrl('');
        setNewSourceSelector('');
        setShowAddSource(false);
      } else {
        showToast('수집지 정보 등록 오류', 'error');
      }
    } catch (err) {
      showToast('수집 채널 등록 실패', 'error');
    }
  };

  // Disable/Enable source Easily
  const handleToggleSource = async (id: string, enabled: boolean) => {
    try {
      const res = await fetch('/api/sources/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, enabled })
      });
      if (res.ok) {
        const data = await res.json();
        setDb(prev => prev ? { ...prev, sources: data.sources } : prev);
        showToast(enabled ? '수집 채널이 활성화되었습니다.' : '수집 채널이 일시정지되었습니다.');
      }
    } catch (err) {
      showToast('채널 상태 토글 오류', 'error');
    }
  };

  // Delete source
  const handleDeleteSource = async (id: string) => {
    if (!confirm('정말로 이 수집 대상을 삭제하시겠습니까? 관련 알림은 히스토리에 보존됩니다.')) return;
    try {
      const res = await fetch(`/api/sources/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        const data = await res.json();
        setDb(prev => prev ? { ...prev, sources: data.sources } : prev);
        showToast('수집 채널이 삭제되었습니다.', 'success');
      }
    } catch (err) {
      showToast('수집 채널 삭제 실패', 'error');
    }
  };

  // Manual Trigger Crawl
  const triggerManualCrawl = async () => {
    if (isFetchingNow) return;
    setIsFetchingNow(true);
    showToast('대한민국 행정포털 실시간 데이터 수집 중...', 'info');
    try {
      const res = await fetch('/api/fetch', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        showToast(`수집 완료! 총 ${data.total}개 검토, 신작 공지 ${data.news}개 발견`, 'success');
        fetchDbState(true);
      } else {
        showToast('크롤러 작업 실패. 로그를 확인하세요.', 'error');
      }
    } catch (err) {
      showToast('수집 요청 중 네트워크 오류가 발생했습니다.', 'error');
    } finally {
      setIsFetchingNow(false);
    }
  };

  // Content Summarization via Local High-Performance Parser
  const triggerAISummarize = async (id: string) => {
    if (summarizingId) return;
    setSummarizingId(id);
    showToast('문서 내용을 분석하여 핵심 사항을 요약하고 있습니다...', 'info');
    try {
      const res = await fetch('/api/notices/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        const data = await res.json();
        setDb(prev => {
          if (!prev) return prev;
          const updated = prev.notices.map(n => n.id === id ? { ...n, aiSummary: data.summary } : n);
          return { ...prev, notices: updated };
        });
        showToast('핵심 내용 요약본이 정상 적용되었습니다!', 'success');
      } else {
        showToast('요약 요청 중 오류가 발생했습니다.', 'error');
      }
    } catch (err) {
      showToast('핵심 요약본 연동 실패', 'error');
    } finally {
      setSummarizingId(null);
    }
  };

  // Resend / Send specific alert notification to configure channels (test notification triggers)
  const triggerNoticeNotification = async (id: string) => {
    if (notifyingId) return;
    setNotifyingId(id);
    showToast('설정된 모든 메신저/이메일 채널로 알림 전송을 다시 트리거합니다...', 'info');
    try {
      const res = await fetch('/api/notices/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        setDb(prev => {
          if (!prev) return prev;
          const updated = prev.notices.map(n => n.id === id ? { ...n, isNotificationSent: true } : n);
          return { ...prev, notices: updated };
        });
        showToast('테스트/재발송 알림 전송 처리가 끝났습니다.', 'success');
      } else {
        showToast('채널 전송 프로세스 중 실패가 생겼습니다.', 'error');
      }
    } catch (err) {
      showToast('알림 전송 오류', 'error');
    } finally {
      setNotifyingId(null);
    }
  };

  // Mark all notices as read
  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/notices/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ readAll: true })
      });
      if (res.ok) {
        const data = await res.json();
        setDb(prev => prev ? { ...prev, notices: data.notices } : prev);
        showToast('모든 알림을 읽음 처리했습니다.');
      }
    } catch (err) {
      showToast('일괄 처리 실패', 'error');
    }
  };

  // Mark single notice as read locally
  const handleMarkSingleRead = async (id: string) => {
    try {
      const res = await fetch('/api/notices/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        setDb(prev => {
          if (!prev) return prev;
          const updated = prev.notices.map(n => n.id === id ? { ...n, isRead: true } : n);
          return { ...prev, notices: updated };
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Filter notices based on search
  const filteredNotices = db?.notices.filter(notice => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      notice.title.toLowerCase().includes(query) ||
      notice.sourceName.toLowerCase().includes(query) ||
      (notice.aiSummary && notice.aiSummary.toLowerCase().includes(query))
    );
  }) || [];

  const unreadCount = db?.notices.filter(n => !n.isRead).length || 0;
  const activeSourcesCount = db?.sources.filter(s => s.enabled).length || 0;

  // Active notification count helper
  const getActiveChannelsCount = () => {
    if (!db?.settings) return 0;
    let count = 0;
    if (db.settings.slackEnabled && db.settings.slackWebhookUrl) count++;
    if (db.settings.discordEnabled && db.settings.discordWebhookUrl) count++;
    if (db.settings.telegramEnabled && db.settings.telegramBotToken && db.settings.telegramChatId) count++;
    if (db.settings.emailEnabled) count++;
    return count;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center">
        <div className="flex space-x-3 items-center">
          <RefreshCw className="animate-spin text-indigo-600 h-8 w-8" />
          <span className="text-lg font-medium text-slate-700">행정 고시공고 알림 시스템 로딩 중...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 selection:bg-indigo-100 antialiased">
      {/* Toast Notification Box */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center space-x-2 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : toast.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-indigo-50 border-indigo-200 text-indigo-800'
            }`}
          >
            <CheckCircle2 className={`h-4 w-4 ${toast.type === 'success' ? 'text-emerald-500' : toast.type === 'error' ? 'text-rose-500' : 'text-indigo-500'}`} />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Main Navigation Header */}
      <header className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-100 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-md shadow-indigo-100">
              <Bell className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-1.5">
                대한민국 행정포털 알리미
              </h1>
              <p className="text-xs text-slate-500 font-medium">정부 행정 웹사이트 실시간 고시공고 수집 및 연동 채널 전송기</p>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              onClick={triggerManualCrawl}
              disabled={isFetchingNow}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                isFetchingNow
                  ? 'bg-indigo-50 text-indigo-400 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white hover:shadow-lg hover:shadow-indigo-100'
              }`}
            >
              <RefreshCw className={`h-4 w-4 ${isFetchingNow ? 'animate-spin' : ''}`} />
              <span>{isFetchingNow ? '수집 분석중...' : '실시간 정보 수집하기'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Statistics & Overview Blocks */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 font-semibold block mb-1 uppercase tracking-wider">미독 알림 수</span>
              <span className="text-3xl font-bold text-slate-800">{unreadCount} <span className="text-sm font-normal text-slate-400">건</span></span>
            </div>
            <div className="h-12 w-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center font-bold">
              N
            </div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 font-semibold block mb-1 uppercase tracking-wider">활성 수집 채널</span>
              <span className="text-3xl font-bold text-slate-800">{activeSourcesCount} / {db?.sources.length} <span className="text-sm font-normal text-slate-400">개</span></span>
            </div>
            <div className="h-12 w-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Globe className="h-5 w-5" />
            </div>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 font-semibold block mb-1 uppercase tracking-wider">활성화된 알림 채널</span>
              <span className="text-3xl font-bold text-slate-800">{getActiveChannelsCount()} <span className="text-sm font-normal text-slate-400">개소</span></span>
            </div>
            <div className="h-12 w-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Send className="h-5 w-5" />
            </div>
          </div>
        </section>

        {/* Dynamic Dual-Column Interaction Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Navigation Control & Custom Settings Column (Left side - 4 spans) */}
          <section className="lg:col-span-4 space-y-6">
            {/* Nav Menu */}
            <div className="bg-white p-2 rounded-2xl border border-slate-100 shadow-sm flex lg:flex-col lg:space-y-1 gap-1">
              <button
                onClick={() => setActiveTab('notices')}
                className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start space-x-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'notices'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <List className="h-4 w-4" />
                <span className="hidden sm:inline">고시·공고 피드</span>
              </button>
              <button
                onClick={() => setActiveTab('sources')}
                className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start space-x-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'sources'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Rss className="h-4 w-4" />
                <span className="hidden sm:inline">수집 채널 관리 ({db?.sources.length})</span>
              </button>
              <button
                onClick={() => setActiveTab('settings')}
                className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start space-x-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'settings'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Settings className="h-4 w-4" />
                <span className="hidden sm:inline">알림 발송처 설정</span>
              </button>
              <button
                onClick={() => setActiveTab('logs')}
                className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start space-x-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'logs'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <History className="h-4 w-4" />
                <span className="hidden sm:inline">크롤러 실행 로그</span>
              </button>
              <button
                onClick={() => {
                  setActiveTab('emails');
                  // Set initial selection
                  if (db?.sentEmails && db.sentEmails.length > 0 && !selectedEmailId) {
                    setSelectedEmailId(db.sentEmails[0].id);
                  }
                }}
                className={`flex-1 lg:flex-initial flex items-center justify-center lg:justify-start space-x-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'emails'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Mail className="h-4 w-4" />
                <span className="hidden sm:inline">가상 메일 수신함 ({db?.sentEmails?.length || 0})</span>
              </button>
            </div>

            {/* Quick Automation settings Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Cpu className="h-4 w-4 text-emerald-500" />
                  <h3 className="text-sm font-semibold text-slate-800">모니터링 스케줄러</h3>
                </div>
                <button
                  onClick={() => handleSaveConfig(!editedAutoFetch, editedInterval)}
                  className={`scale-90 relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    editedAutoFetch ? 'bg-indigo-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      editedAutoFetch ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="text-xs text-slate-500 leading-relaxed border-t border-slate-100 pt-3">
                서버가 주기적으로 백그라운드에서 행정 사이트를 검사합니다. 새로운 내용이 확인되면 지정된 연동 채널로 자동 발송됩니다.
              </div>

              {editedAutoFetch && (
                <div className="space-y-2 pt-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-medium text-slate-600">수집 정기 주기</span>
                    <span className="font-bold text-indigo-600">{editedInterval}분 주기</span>
                  </div>
                  <input
                    type="range"
                    min="15"
                    max="180"
                    step="15"
                    value={editedInterval}
                    onChange={(e) => setEditedInterval(parseInt(e.target.value))}
                    onMouseUp={() => handleSaveConfig(editedAutoFetch, editedInterval)}
                    onTouchEnd={() => handleSaveConfig(editedAutoFetch, editedInterval)}
                    className="w-full accent-indigo-600 cursor-pointer h-1.5 bg-slate-100 rounded-lg appearance-none"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>15분 (가장 빠름)</span>
                    <span>3시간</span>
                  </div>
                </div>
              )}
            </div>

            {/* Platform Feature Status */}
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-5 rounded-2xl text-white shadow-md relative overflow-hidden">
              <div className="absolute right-0 bottom-0 translate-x-1/4 translate-y-1/4 opacity-10">
                <Sparkles className="h-32 w-32 text-indigo-400" />
              </div>
              <div className="flex items-center space-x-2 text-indigo-400 text-xs font-semibold uppercase tracking-wider mb-2">
                <span className="inline-block h-2 w-2 rounded-full bg-indigo-400 animate-pulse"></span>
                <span>Core Parser Active</span>
              </div>
              <h4 className="text-sm font-bold mb-1.5 flex items-center gap-1">
                행정 문서 핵심 3줄 요약 탑재
              </h4>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                정부 기관 특유의 딱딱하고 긴 법률식 행정 어조를 즉각 파악하여, 3라인의 명확한 핵심 목록형 요약으로 가공합니다. 알림 수신 시 내용의 신속한 파악에 특화되어 있습니다.
              </p>
            </div>
          </section>

          {/* Active Work Flow Center (Right side - 8 spans) */}
          <section className="lg:col-span-8">
            <AnimatePresence mode="wait">
              {/* TAB 1: NOTICES STREAM FEED */}
              {activeTab === 'notices' && (
                <motion.div
                  key="notices-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row items-center sm:space-x-3 gap-3">
                    <div className="relative flex-1 w-full">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="공고 부처, 주요 제목 및 키워드로 고시 피드 검색..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl text-sm transition-all focus:outline-none"
                      />
                    </div>
                    {unreadCount > 0 && (
                      <button
                        onClick={handleMarkAllRead}
                        className="w-full sm:w-auto text-xs font-semibold text-slate-600 hover:text-indigo-600 whitespace-nowrap bg-slate-100 hover:bg-slate-200 px-4 py-2.5 rounded-xl transition-all"
                      >
                        모두 읽음 표시
                      </button>
                    )}
                  </div>

                  {/* Notices list wrap */}
                  <div className="space-y-3">
                    {filteredNotices.length > 0 ? (
                      filteredNotices.map((notice) => (
                        <div
                          key={notice.id}
                          onClick={() => handleMarkSingleRead(notice.id)}
                          className={`bg-white rounded-2xl border transition-all p-5 shadow-sm relative group hover:border-slate-300 ${
                            !notice.isRead ? 'border-l-4 border-l-orange-500' : 'border-slate-100'
                          }`}
                        >
                          {/* Top Meta info */}
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded bg-slate-100 text-slate-600">
                              {notice.sourceName}
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              수집: {new Date(notice.crawledAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            <span className="text-[10px] text-slate-500 ml-auto font-medium">
                              등록일: {notice.date}
                            </span>
                          </div>

                          {/* Notice title */}
                          <h4 className="text-[15px] font-bold text-slate-800 leading-snug group-hover:text-indigo-600 transition-colors mb-3">
                            {notice.title}
                          </h4>

                          {/* Notice summary block */}
                          {notice.aiSummary ? (
                            <div className="bg-indigo-50/50 rounded-xl p-3.5 border border-indigo-100 text-xs text-indigo-900 leading-relaxed space-y-1 mb-4 relative">
                              <div className="absolute right-3.5 top-3.5 text-[9px] uppercase tracking-wider font-extrabold text-indigo-500 flex items-center space-x-1">
                                <Sparkles className="h-3 w-3" />
                                <span>문서 핵심 요약</span>
                              </div>
                              <div className="whitespace-pre-line font-medium pr-16">{notice.aiSummary}</div>
                            </div>
                          ) : (
                            notice.description && (
                              <p className="text-xs text-slate-500 leading-relaxed mb-4 line-clamp-2">
                                {notice.description}
                              </p>
                            )
                          )}

                          {/* Action Items */}
                          <div className="flex items-center space-x-2 border-t border-slate-50 pt-3">
                            {!notice.aiSummary && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerAISummarize(notice.id);
                                }}
                                disabled={summarizingId === notice.id}
                                className="flex items-center space-x-1.5 text-xs text-indigo-600 bg-indigo-50 hover:bg-indigo-100/80 px-3 py-1.5 rounded-lg transition-all"
                              >
                                <Sparkles className={`h-3.5 w-3.5 ${summarizingId === notice.id ? 'animate-spin' : ''}`} />
                                <span>{summarizingId === notice.id ? '분석 중...' : '행정 문서 핵심 요약'}</span>
                              </button>
                            )}

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                triggerNoticeNotification(notice.id);
                              }}
                              disabled={notifyingId === notice.id}
                              className="flex items-center space-x-1.5 text-xs text-slate-600 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-lg transition-all"
                            >
                              <Send className={`h-3 w-3 ${notifyingId === notice.id ? 'animate-spin' : ''}`} />
                              <span>{notifyingId === notice.id ? '전송 처리중...' : '알림 수동 재전송'}</span>
                            </button>

                            <a
                              href={notice.link}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-xs text-slate-500 hover:text-indigo-600 flex items-center space-x-1 ml-auto transition-all"
                            >
                              <span>원문 사이트 확인</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center shadow-sm">
                        <AlertTriangle className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                        <span className="text-lg font-bold text-slate-700 block">검색 결과 또는 데이터가 없습니다</span>
                        <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                          행정포털 알리미 등록 사이트를 점검하시거나, 우측 상단의 "실시간 정보 수집하기"를 클릭해 무작위 호출을 조치해 보시기 바랍니다.
                        </p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* TAB 2: PORTAL SOURCES CONFIGURATOR */}
              {activeTab === 'sources' && (
                <motion.div
                  key="sources-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-slate-800">모니터링 포털 정보 채널</h3>
                        <p className="text-xs text-slate-400 mt-0.5">실시간으로 새로운 공고를 조회할 소스 채널 목록입니다.</p>
                      </div>
                      <button
                        onClick={() => setShowAddSource(!showAddSource)}
                        className="flex items-center space-x-1.5 bg-indigo-600 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold hover:bg-indigo-700 transition-all shadow-sm"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>수집처 신규 추가</span>
                      </button>
                    </div>

                    {/* Add Custom Source form overlay */}
                    {showAddSource && (
                      <motion.form
                        onSubmit={handleAddSource}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="bg-slate-50 rounded-2xl p-5 border border-slate-200/60 space-y-4"
                      >
                        <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                          <span className="text-xs font-bold text-slate-700">새 국가기관 수집처 추가</span>
                          <button type="button" onClick={() => setShowAddSource(false)}>
                            <X className="h-4 w-4 text-slate-400 hover:text-rose-500" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-600 block">수집처 부서/서비스 이름</label>
                            <input
                              type="text"
                              value={newSourceName}
                              onChange={(e) => setNewSourceName(e.target.value)}
                              placeholder="예: 보건복지부 새소식"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-600 block">수집 방식 유형</label>
                            <select
                              value={newSourceType}
                              onChange={(e) => setNewSourceType(e.target.value as 'rss' | 'html_scrape')}
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                            >
                              <option value="rss">RSS 피드 형식 (가장 권장)</option>
                              <option value="html_scrape">HTML 웹 스크래핑 형식 (일반 게시판용)</option>
                            </select>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-600 block">수집 URL 주소 (RSS 주소 또는 게시판 URL)</label>
                          <input
                            type="url"
                            value={newSourceUrl}
                            onChange={(e) => setNewSourceUrl(e.target.value)}
                            placeholder="https://example.go.kr/.../rss.do"
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        {newSourceType === 'html_scrape' && (
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-600 block">
                              HTML CSS Selector (제목 요소 대상)기입 <span className="text-slate-400 font-normal">| 생략시 기본값 td.subject a 사용</span>
                            </label>
                            <input
                              type="text"
                              value={newSourceSelector}
                              onChange={(e) => setNewSourceSelector(e.target.value)}
                              placeholder="예: div.board-list tr td.subject a"
                              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                            />
                            <p className="text-[10px] text-slate-400">
                              특정 사이트의 고유 태그가 있다면 기재하고, 모를 경우 비워두면 보편적인 공공기관 게시판 셀렉터를 자동 매칭합니다.
                            </p>
                          </div>
                        )}

                        <div className="flex justify-end space-x-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setShowAddSource(false)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 bg-white border border-slate-200 rounded-lg"
                          >
                            취소
                          </button>
                          <button
                            type="submit"
                            className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm"
                          >
                            수집처 적용 추가
                          </button>
                        </div>
                      </motion.form>
                    )}

                    {/* Sources listing */}
                    <div className="divide-y divide-slate-100">
                      {db?.sources.map((source) => (
                        <div key={source.id} className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 group">
                          <div className="space-y-1 max-w-lg">
                            <div className="flex items-center space-x-2">
                              <span className="font-bold text-slate-800 text-sm">{source.name}</span>
                              <span className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded ${
                                source.type === 'rss' ? 'bg-sky-50 text-sky-600' : 'bg-teal-50 text-teal-600'
                              }`}>
                                {source.type}
                              </span>
                            </div>
                            <span className="text-xs text-slate-400 truncate block">{source.url}</span>
                            {source.selector && (
                              <span className="text-[10px] font-mono text-slate-500 block">상세 HTML태그: {source.selector}</span>
                            )}
                          </div>

                          <div className="flex items-center space-x-3 sm:self-center self-end">
                            {/* Enable Toggle Status */}
                            <button
                              onClick={() => handleToggleSource(source.id, !source.enabled)}
                              className={`flex items-center space-x-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition-all ${
                                source.enabled
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                              }`}
                            >
                              {source.enabled ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                              <span>{source.enabled ? '구동중' : '중지됨'}</span>
                            </button>

                            <button
                              onClick={() => handleDeleteSource(source.id)}
                              className="text-slate-400 hover:text-rose-500 p-1.5 hover:bg-rose-50 rounded-lg transition-all"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 3: ALERT CHANNELS CONFIG (SLACK, DISCORD, TELEGRAM, EMAIL) */}
              {activeTab === 'settings' && editedSettings && (
                <motion.div
                  key="settings-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm space-y-6">
                    <div>
                      <h3 className="text-base font-bold text-slate-800">알림 연동 채널 구성</h3>
                      <p className="text-xs text-slate-400 mt-0.5">정부 포털에 실시간 게시글이 전송될 대상 주소를 연동합니다.</p>
                    </div>

                    <div className="space-y-6">
                      
                      {/* Slack Option */}
                      <div className="p-4 rounded-xl border border-slate-100 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <span className="p-2 bg-slate-100 rounded-lg block font-bold text-slate-700 text-xs text-center min-w-[50px]">
                              Slack
                            </span>
                            <div>
                              <span className="text-sm font-bold text-slate-800 block">슬랙 수신 연동</span>
                              <span className="text-[10px] text-slate-400">Incoming Webhook을 연동하여 작업방에 자동 발송합니다.</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditedSettings({ ...editedSettings, slackEnabled: !editedSettings.slackEnabled })}
                            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              editedSettings.slackEnabled ? 'bg-indigo-600' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                editedSettings.slackEnabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                        {editedSettings.slackEnabled && (
                          <div className="space-y-1.5 pt-2">
                            <label className="text-xs font-bold text-slate-600 block">Slack Webhook URL</label>
                            <input
                              type="url"
                              value={editedSettings.slackWebhookUrl}
                              onChange={(e) => setEditedSettings({ ...editedSettings, slackWebhookUrl: e.target.value })}
                              placeholder="https://hooks.slack.com/services/..."
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        )}
                      </div>

                      {/* Discord Option */}
                      <div className="p-4 rounded-xl border border-slate-100 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <span className="p-2 bg-slate-100 rounded-lg block font-bold text-slate-700 text-xs text-center min-w-[50px]">
                              Discord
                            </span>
                            <div>
                              <span className="text-sm font-bold text-slate-800 block">디스코드 수신 연동</span>
                              <span className="text-[10px] text-slate-400">디스코드 채널 웹훅을 기재하여 실시간 알림을 보냅니다.</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditedSettings({ ...editedSettings, discordEnabled: !editedSettings.discordEnabled })}
                            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              editedSettings.discordEnabled ? 'bg-indigo-600' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                editedSettings.discordEnabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                        {editedSettings.discordEnabled && (
                          <div className="space-y-1.5 pt-2">
                            <label className="text-xs font-bold text-slate-600 block">Discord Webhook URL</label>
                            <input
                              type="url"
                              value={editedSettings.discordWebhookUrl}
                              onChange={(e) => setEditedSettings({ ...editedSettings, discordWebhookUrl: e.target.value })}
                              placeholder="https://discord.com/api/webhooks/..."
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        )}
                      </div>

                      {/* Telegram Bot Option */}
                      <div className="p-4 rounded-xl border border-slate-100 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <span className="p-2 bg-slate-100 rounded-lg block font-bold text-slate-700 text-xs text-center min-w-[50px]">
                              텔레그램
                            </span>
                            <div>
                              <span className="text-sm font-bold text-slate-800 block">텔레그램 봇 채널 발송</span>
                              <span className="text-[10px] text-slate-400">텔레그램의 전용 알리미 봇 API와 Chat ID를 연동합니다.</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditedSettings({ ...editedSettings, telegramEnabled: !editedSettings.telegramEnabled })}
                            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              editedSettings.telegramEnabled ? 'bg-indigo-600' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                editedSettings.telegramEnabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                        {editedSettings.telegramEnabled && (
                          <div className="space-y-3 pt-2">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-600 block">Telegram Bot Token</label>
                                <input
                                  type="text"
                                  value={editedSettings.telegramBotToken}
                                  onChange={(e) => setEditedSettings({ ...editedSettings, telegramBotToken: e.target.value })}
                                  placeholder="123456:ABC-DEF..."
                                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500 font-mono"
                                />
                              </div>
                              <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-600 block">Telegram Chat ID</label>
                                <input
                                  type="text"
                                  value={editedSettings.telegramChatId}
                                  onChange={(e) => setEditedSettings({ ...editedSettings, telegramChatId: e.target.value })}
                                  placeholder="예: 8126623995 또는 그룹ID"
                                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500 font-mono"
                                />
                              </div>
                            </div>

                            {/* Live Chat ID Lookup Assistant */}
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => checkTelegramUpdates(editedSettings.telegramBotToken)}
                                  disabled={isCheckingTelegram}
                                  className="flex items-center space-x-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 disabled:opacity-50 rounded-xl text-xs font-bold transition-all select-none"
                                >
                                  {isCheckingTelegram ? (
                                    <RefreshCw className="h-3 w-3 animate-spin text-indigo-600" />
                                  ) : (
                                    <Search className="h-3.5 w-3.5" />
                                  )}
                                  <span>{isCheckingTelegram ? '대화 목록 조회 중...' : '내 Chat ID 자동 조회 (추천)'}</span>
                                </button>
                                <span className="text-[10px] text-slate-400">
                                  봇에게 "안녕" 등을 보낸 직후 누르면 내 Chat ID를 자동 인식합니다!
                                </span>
                              </div>

                              {telegramError && (
                                <div className="p-3 bg-rose-50/70 border border-rose-100 text-rose-800 text-[11px] rounded-xl leading-relaxed whitespace-pre-line">
                                  {telegramError}
                                </div>
                              )}

                              {telegramChats.length > 0 && (
                                <div className="border border-indigo-100 bg-indigo-50/30 rounded-xl p-3 space-y-2">
                                  <p className="text-[11px] font-bold text-indigo-900 flex items-center gap-1">
                                    📬 봇 대화방에서 확인된 고유 Chat ID 목록:
                                  </p>
                                  <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
                                    {telegramChats.map((chat: any) => (
                                      <div key={chat.chatId} className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 bg-white rounded-lg border border-slate-100 shadow-sm text-xs gap-2 list-none">
                                        <div className="space-y-0.5">
                                          <div className="font-semibold text-slate-700 flex items-center gap-1.5 flex-wrap">
                                            <span>👤 {chat.firstName || ''} {chat.lastName || ''}</span>
                                            {chat.username && <span className="text-[10px] text-slate-400">(@{chat.username})</span>}
                                            <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-100 px-1.5 py-0.1 rounded font-mono font-semibold">ID: {chat.chatId}</span>
                                          </div>
                                          <p className="text-[10px] text-slate-400">
                                            최신 입력 메시지: <span className="font-medium text-slate-600">"{chat.text}"</span>
                                          </p>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditedSettings({ ...editedSettings, telegramChatId: chat.chatId.toString() });
                                            showToast(`Chat ID(${chat.chatId})가 입력란에 자동 적용되었습니다. 저장을 완료해 주세요!`, 'success');
                                          }}
                                          className="flex items-center space-x-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold transition-all whitespace-nowrap self-start sm:self-center"
                                        >
                                          <Check className="h-3 w-3" />
                                          <span>선택 적용</span>
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="bg-amber-50/70 border border-amber-100 rounded-xl p-3 text-[10px] text-amber-800 leading-relaxed space-y-1">
                              <p className="font-bold">⚠️ 텔레그램 연동 시 필수 확인사항:</p>
                              <ol className="list-decimal pl-4 space-y-0.5">
                                <li>텔레그램 앱에서 생성하신 봇(@봇이름)을 검색하여 입장 후 반드시 <b>[시작] (또는 /start 메시지 전송)</b>을 눌러 대화를 시작해야 합니다. (이 단계를 누락하면 <code>chat not found</code> 오류로 발송되지 않습니다.)</li>
                                <li>봇에게 대화를 보낸 이후, 본인의 텔레그램 고유 <b>Chat ID (숫자)</b>를 기입하셔야 정상 발송됩니다.</li>
                                <li>설정을 저장하신 뒤, '고시·공고 피드' 탭에서 아무 공고 카드의 <b>[알림 수동 재전송]</b> 버튼을 한번 눌러 전송이 잘 오는지 실시간으로 직접 확인해 보세요!</li>
                              </ol>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Outgoing Email Option */}
                      <div className="p-4 rounded-xl border border-slate-100 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <span className="p-2 bg-slate-100 rounded-lg block font-bold text-slate-700 text-xs text-center min-w-[50px]">
                              이메일
                            </span>
                            <div>
                              <span className="text-sm font-bold text-slate-800 block">이메일 알림 연동</span>
                              <span className="text-[10px] text-slate-400">지정한 이메일로 수집 정보를 포워딩합니다 (활동 로그 연동).</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditedSettings({ ...editedSettings, emailEnabled: !editedSettings.emailEnabled })}
                            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              editedSettings.emailEnabled ? 'bg-indigo-600' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                editedSettings.emailEnabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                        {editedSettings.emailEnabled && (
                          <div className="space-y-4 pt-2">
                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-slate-600 block">수신 이메일 주소</label>
                              <input
                                type="email"
                                value={editedSettings.emailRecipient}
                                onChange={(e) => setEditedSettings({ ...editedSettings, emailRecipient: e.target.value })}
                                placeholder="user@example.com"
                                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-indigo-500"
                              />
                            </div>

                            <div className="border-t border-slate-100 pt-3">
                              <span className="text-xs font-bold text-slate-700 block mb-1"> 실제 아웃룩/외부 메일 연동 설정 (SMTP - 선택사항)</span>
                              <span className="text-[10px] text-slate-400 block mb-3 leading-relaxed">
                                실제 이메일 계정(구글 앱 비밀번호, 네이버 SMTP 등)을 입력하시면, 수신 이메일 주소로 실제 메일이 자동 발송됩니다. 미설정 시 <b>'가상 메일 수신함'</b> 탭에서 시뮬레이션용 메일 본문 레이아웃을 확인 및 검수하실 수 있습니다.
                              </span>
                              
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 block">SMTP 서버 주소</label>
                                  <input
                                    type="text"
                                    value={editedSettings.smtpHost || ''}
                                    onChange={(e) => setEditedSettings({ ...editedSettings, smtpHost: e.target.value })}
                                    placeholder="smtp.gmail.com"
                                    className="w-full px-2.5 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500 font-mono"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 block">포트 (Port)</label>
                                  <input
                                    type="text"
                                    value={editedSettings.smtpPort || ''}
                                    onChange={(e) => setEditedSettings({ ...editedSettings, smtpPort: e.target.value })}
                                    placeholder="465 또는 587"
                                    className="w-full px-2.5 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500 font-mono"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 block">계정 (ID/SMTP Email)</label>
                                  <input
                                    type="text"
                                    value={editedSettings.smtpUser || ''}
                                    onChange={(e) => setEditedSettings({ ...editedSettings, smtpUser: e.target.value })}
                                    placeholder="your-id@gmail.com"
                                    className="w-full px-2.5 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500 font-mono"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold text-slate-500 block">비밀번호 (App Key)</label>
                                  <input
                                    type="password"
                                    value={editedSettings.smtpPass || ''}
                                    onChange={(e) => setEditedSettings({ ...editedSettings, smtpPass: e.target.value })}
                                    placeholder="••••••••••••••••"
                                    className="w-full px-2.5 py-1.5 bg-slate-50/70 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-indigo-500 font-mono"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                    </div>

                    <div className="flex justify-end pt-4 border-t border-slate-100">
                      <button
                        type="submit"
                        className="bg-indigo-600 text-white hover:bg-indigo-700 px-6 py-2.5 rounded-xl text-xs font-bold shadow-md shadow-indigo-100 transition-all"
                      >
                        알림 수신 설정 모두 구동 및 저장하기
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* TAB 4: RUNNING LOGS & SYSTEM EVENTS */}
              {activeTab === 'logs' && (
                <motion.div
                  key="logs-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm space-y-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <h3 className="text-base font-bold text-slate-800">실시간 로그 피드</h3>
                        <p className="text-xs text-slate-400 mt-0.5">시스템 크롤러 주기 실행과 메신저 전송 결과 로그입니다.</p>
                      </div>
                      <span className="text-[10px] text-slate-400 bg-slate-50 border border-slate-100 px-2 py-1 rounded">오토 싱크 활성</span>
                    </div>

                    <div className="bg-slate-950 text-slate-200 rounded-2xl p-5 font-mono text-xs leading-relaxed max-h-[500px] overflow-y-auto space-y-2.5 scrollbar-thin scrollbar-thumb-slate-800">
                      {db && db.logs.length > 0 ? (
                        db.logs.map((log) => (
                          <div key={log.id} className="border-b border-slate-900 pb-2 last:border-0 last:pb-0 flex items-start gap-2.5">
                            <span className="text-slate-500 select-none text-[10px] shrink-0 pt-0.5">
                              [{new Date(log.timestamp).toLocaleTimeString()}]
                            </span>
                            <span className={`font-bold select-none text-[10px] uppercase px-1.5 py-px shrink-0 rounded ${
                              log.type === 'crawler' ? 'bg-sky-950 text-sky-400 border border-sky-900' :
                              log.type === 'notification' ? 'bg-indigo-950 text-indigo-400 border border-indigo-900' :
                              'bg-slate-900 text-slate-400 border border-slate-800'
                            }`}>
                              {log.type === 'crawler' ? 'crawling' : log.type === 'notification' ? 'dispatch' : 'system'}
                            </span>
                            <span className={`${
                              log.status === 'error' ? 'text-rose-400 font-bold' :
                              log.status === 'success' ? 'text-emerald-400' :
                              log.status === 'warning' ? 'text-amber-400' : 'text-slate-300'
                            }`}>
                              {log.message}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="text-slate-500 text-center py-10 italic">기록된 이벤트가 한 개도 없습니다.</div>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 5: VIRTUAL EMAIL INBOX */}
              {activeTab === 'emails' && (
                <motion.div
                  key="emails-tab"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="space-y-6"
                >
                  <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-slate-100 gap-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                          📬 가상 메일 수신함 <span className="text-xs font-normal text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">Virtual Sandbox</span>
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                          설정된 이메일 주소(<b>{db?.settings.emailRecipient || 'khujin@gmail.com'}</b>)로 실제로 전송 생성된 정부 알림 메일들의 본문 레이아웃을 확인 및 검수할 수 있습니다.
                        </p>
                      </div>
                      {db?.sentEmails && db.sentEmails.length > 0 && (
                        <button
                          onClick={async () => {
                            if (!confirm('수신함의 모든 보낸 메일 이력을 삭제하시겠습니까?')) return;
                            try {
                              const res = await fetch('/api/emails', { method: 'DELETE' });
                              if (res.ok) {
                                fetchDbState(true);
                                showToast('수신함이 모두 깨끗하게 비워졌습니다.', 'success');
                              }
                            } catch (e) {
                              showToast('가상 메일 삭제 오류', 'error');
                            }
                          }}
                          className="flex items-center space-x-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-semibold self-start sm:self-center transition-all"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>전체 삭제</span>
                        </button>
                      )}
                    </div>

                    {db?.sentEmails && db.sentEmails.length > 0 ? (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        {/* Email list Sidebar */}
                        <div className="lg:col-span-5 space-y-2 max-h-[500px] overflow-y-auto pr-1">
                          {db.sentEmails.map((email, idx) => (
                            <div
                              key={email.id}
                              onClick={() => setSelectedEmailId(email.id)}
                              className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                                selectedEmailId === email.id || (!selectedEmailId && idx === 0)
                                  ? 'bg-indigo-50/70 border-indigo-200 shadow-sm'
                                  : 'hover:bg-slate-50 border-slate-100'
                              }`}
                            >
                              <div className="text-[10px] text-slate-400 flex justify-between items-center mb-1">
                                <span className="font-semibold">{email.recipient}</span>
                                <span>{new Date(email.sentAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</span>
                              </div>
                              <h4 className="text-xs font-bold text-slate-800 line-clamp-2 leading-snug">
                                {email.subject}
                              </h4>
                            </div>
                          ))}
                        </div>

                        {/* Selected Email display Pane */}
                        <div className="lg:col-span-7 border border-slate-200 rounded-xl overflow-hidden bg-white min-h-[450px] shadow-sm flex flex-col">
                          {(() => {
                            const email = db.sentEmails.find(e => e.id === selectedEmailId) || db.sentEmails[0];
                            if (!email) return null;
                            return (
                              <div className="flex flex-col h-full bg-white">
                                <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-1">
                                  <div className="text-xs text-slate-500">
                                    <b>보낸사람:</b> <span className="font-medium text-slate-700">행정포털 알리미 &lt;noreply@portal-alert.or.kr&gt;</span>
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    <b>받는사람:</b> <span className="font-medium text-slate-700">{email.recipient}</span>
                                  </div>
                                  <div className="text-xs text-slate-500">
                                    <b>발송시각:</b> <span className="font-medium text-slate-700">{new Date(email.sentAt).toLocaleString('ko-KR')}</span>
                                  </div>
                                  <div className="text-sm font-bold text-slate-900 pt-2 border-t border-slate-200/50 mt-2">
                                    {email.subject}
                                  </div>
                                </div>
                                <div className="p-4 overflow-y-auto bg-slate-100/40 flex-1">
                                  <div
                                    className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm w-full mx-auto"
                                    dangerouslySetInnerHTML={{ __html: email.bodyHtml }}
                                  />
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    ) : (
                      <div className="p-12 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                        <Mail className="h-10 w-10 text-slate-300 mx-auto mb-3" />
                        <span className="text-sm font-bold text-slate-600">수신된 시뮬레이션 메일이 아직 없습니다</span>
                        <p className="text-xs text-slate-400 mt-1.5 max-w-sm mx-auto">
                          '고시·공고 피드' 탭에서 원하는 성남시 고시공시 카드의 <b>[알림 수동 재전송]</b> 기능을 발송해 보세요! 요약된 핵심 내용이 탑재된 실물 알림 메일 서식이 이곳에 즉시 수신 및 기록됩니다.
                        </p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

        </div>
      </main>

      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-slate-100 mt-20 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-3">
        <div>
          <span>행정포털 알림 서비스 © {new Date().getFullYear()}</span>
        </div>
        <div className="flex space-x-4">
          <span>데이터 출처: 공공데이터포털, 정부24, 대한민국 정부 부처 RSS 공지</span>
          <span>·</span>
          <span>Engine: Core Local Parser & Cheerio Scraper</span>
        </div>
      </footer>
    </div>
  );
}
