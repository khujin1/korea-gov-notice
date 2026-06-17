/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import { DatabaseSchema, NoticeSource, NotificationSettings, LogEntry, AppConfig, NoticeItem } from '../types';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'db.json');

const DEFAULT_SOURCES: NoticeSource[] = [
  {
    id: 'seongnam_announcements',
    name: '성남시청 고시·공고 (HTML)',
    url: 'https://www.seongnam.go.kr/city/seongnamNews/notice.do',
    type: 'html_scrape',
    selector: 'span.title a, td.subject a, a.title, .board-list .title a, td.left a, .subject a',
    enabled: true
  },
  {
    id: 'seongnam_public_notice_electricity',
    name: '성남시청 고시공고 (전기 검색)',
    url: 'https://eminwon.seongnam.go.kr/emwp/gov/mogaha/ntis/web/ofr/action/OfrAction.do',
    type: 'html_scrape',
    method: 'POST',
    body: 'jndinm=OfrNotAncmtEJB&context=NTIS&method=selectListOfrNotAncmt&methodnm=selectListOfrNotAncmtHomepage&not_ancmt_se_code=01,02,03,04,05,06,07&homepage_pbs_yn=Y&subCheck=Y&epcCheck=Y&countYn=Y&title=%EA%B3%A0%EC%8B%9C%EA%B3%B5%EA%B3%A0&pageIndex=&Key=B_Subject&not_ancmt_sj=%EC%A0%84%EA%B8%B0&not_ancmt_cn=&dept_nm=&ofr_pageSize=20',
    selector: '.tblWrap tbody tr td.title a',
    enabled: true
  }
];

const SAMPLE_NOTICES: NoticeItem[] = [
  {
    id: "seongnam-notice-ev-2026",
    sourceId: "seongnam_announcements",
    sourceName: "성남시청 고시·공고 (HTML)",
    title: "성남시 공고 제2026-419호: 2026년 성남시 전기자동차(승용, 화물) 보급 사업 공고",
    link: "https://www.seongnam.go.kr/city/seongnamNews/notice.do?menuNo=1000557&mode=view&noticeSeq=419",
    date: "2026-02-06",
    description: "성남시 관내 대기환경 개선을 위한 2026년 전기자동차(승용, 화물) 민간 보급사업 계획을 다음과 같이 공고하오니 보조금 지원을 희망하는 개인, 법인 등께서는 절차에 따라 신청해 주시기 바랍니다. 지원 대상: 신청일 기준 성남시에 주소를 둔 만 18세 이상 시민 및 관내 법인.",
    crawledAt: new Date().toISOString(),
    isRead: false,
    isNotificationSent: false,
    aiSummary: "• 성남시 대기환경 개선을 목표로 하는 '2026년 전기자동차 보조금 지원사업'이 개시되었습니다.\n• 만 18세 이상의 성남시 거주 시민 또는 관내 등록된 기업·법인이 신청 가능 타겟입니다.\n• 승용차 및 화물 승합 보조금이 지급되며, 예산 소진 시 조기 마감될 수 있으니 신속한 지원서 제출을 권장합니다."
  },
  {
    id: "seongnam-notice-rent-2026",
    sourceId: "seongnam_announcements",
    sourceName: "성남시청 고시·공고 (HTML)",
    title: "성남시 공고 제2026-425호: 2026년 청년 전월세보증금 대출이자 지원사업 신청 공고",
    link: "https://www.seongnam.go.kr/city/seongnamNews/notice.do?menuNo=1000557&mode=view&noticeSeq=425",
    date: "2026-02-15",
    description: "청년 가구의 주거비 부담 경감 및 안정적인 주거 정착을 돕기 위해 시행하는 「2026년 성남시 청년 전월세보증금 대출이자 지원사업」 대상 모집을 다음과 같이 안내합니다.",
    crawledAt: new Date(Date.now() - 3600000).toISOString(),
    isRead: false,
    isNotificationSent: false,
    aiSummary: "• 성남시 청년층의 주거비 안정을 돕는 전월세 대출 이자 지원금 사업 신청이 시작되었습니다.\n• 연소득 및 거주 조건기준을 충족하는 성남시 거주 무주택 청년 임차인이 대상입니다.\n• 가입 선정 시 대출 추천 및 이자 납부 대금 일부에 대한 시비 보전금이 매칭 지원됩니다."
  },
  {
    id: "seongnam-notice-biz-2026",
    sourceId: "seongnam_announcements",
    sourceName: "성남시청 고시·공고 (HTML)",
    title: "성남시 공고 제2026-398호: 2026년 소상공인 특례보증 및 이차보전 지원사업 공고",
    link: "https://www.seongnam.go.kr/city/seongnamNews/notice.do?menuNo=1000557&mode=view&noticeSeq=398",
    date: "2026-02-01",
    description: "경기 침체 및 자금 융통에 애로를 겪는 성남시 관내 소상공인의 경영 안정 지정을 위해 경기신용보증재단과 연계한 특례보증 지원 사업을 공고합니다.",
    crawledAt: new Date(Date.now() - 7200000).toISOString(),
    isRead: true,
    isNotificationSent: true,
    aiSummary: "• 관내 소상공인들을 구제하기 위한 경기신용보증재단 연계 '무담보 특례보증 자금 융자' 사업 공고입니다.\n• 보증 한도는 업체 기준 최대 5천만원이며, 시에서 이자 차액보전(이차보전)을 2% 범위 내 추가 적립 융자 지원합니다.\n• 성남시 관내 사업자등록 및 영업 개시 후 2개월 이상이 경과한 소상공인을 집중 타겟으로 합니다."
  }
];

const DEFAULT_SETTINGS: NotificationSettings = {
  slackEnabled: false,
  slackWebhookUrl: '',
  discordEnabled: false,
  discordWebhookUrl: '',
  emailEnabled: true,
  emailRecipient: 'khujin@gmail.com', // Pre-populated from user metadata
  smtpHost: '',
  smtpPort: '',
  smtpUser: '',
  smtpPass: '',
  telegramEnabled: false,
  telegramBotToken: '',
  telegramChatId: ''
};

const DEFAULT_CONFIG: AppConfig = {
  intervalMinutes: 30,
  autoFetchEnabled: true
};

const DEFAULT_DB: DatabaseSchema = {
  sources: DEFAULT_SOURCES,
  notices: SAMPLE_NOTICES,
  settings: DEFAULT_SETTINGS,
  logs: [
    {
      id: 'system_init',
      timestamp: new Date().toISOString(),
      type: 'system',
      status: 'info',
      message: '행정포털 알림 시스템이 성공적으로 초기화되었습니다.'
    }
  ],
  config: DEFAULT_CONFIG,
  sentEmails: []
};

function ensureDbExists() {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), 'utf8');
  }
}

export function readDb(): DatabaseSchema {
  try {
    ensureDbExists();
    const data = fs.readFileSync(DB_FILE, 'utf8');
    const db = JSON.parse(data) as DatabaseSchema;
    
    let updated = false;

    // Filter and keep ONLY Seongnam sources
    const originalCount = db.sources.length;
    db.sources = db.sources.filter(s => s.id === 'seongnam_announcements' || s.id === 'seongnam_public_notice_electricity' || s.name.includes('성남'));
    if (db.sources.length !== originalCount) {
      updated = true;
    }

    // Auto-migration to insert Seongnam and any new default sources if they don't exist
    for (const defSource of DEFAULT_SOURCES) {
      if (!db.sources.some(s => s.id === defSource.id)) {
        db.sources.push(defSource);
        updated = true;
      }
    }

    // Auto-migrate notices if they are empty or missing
    if (!db.notices || db.notices.length === 0) {
      db.notices = SAMPLE_NOTICES;
      updated = true;
    }

    // Auto-migrate sentEmails
    if (!db.sentEmails) {
      db.sentEmails = [];
      updated = true;
    }
    
    if (updated) {
      fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
    }
    
    return db;
  } catch (error) {
    console.error('Error reading database file:', error);
    return DEFAULT_DB;
  }
}

export function writeDb(db: DatabaseSchema) {
  try {
    ensureDbExists();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch (error) {
    console.error('Error writing database file:', error);
  }
}

export function addLog(type: 'crawler' | 'notification' | 'system', status: 'info' | 'success' | 'warning' | 'error', message: string) {
  const db = readDb();
  const newLog: LogEntry = {
    id: Math.random().toString(36).substring(2, 9),
    timestamp: new Date().toISOString(),
    type,
    status,
    message
  };
  db.logs.unshift(newLog);
  // Cap logs at 100 entries to prevent file bloat
  if (db.logs.length > 100) {
    db.logs = db.logs.slice(0, 100);
  }
  writeDb(db);
}
