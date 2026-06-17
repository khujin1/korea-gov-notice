/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SourceType = 'rss' | 'html_scrape';

export interface NoticeSource {
  id: string;
  name: string;
  url: string;
  type: SourceType;
  enabled: boolean;
  selector?: string; // CSS selector of notice title elements for html scraping
  method?: 'GET' | 'POST';
  body?: string;
}

export interface NoticeItem {
  id: string; // Hash or unique key (e.g. sourcePath + title)
  sourceId: string;
  sourceName: string;
  title: string;
  link: string;
  date: string;
  description?: string;
  crawledAt: string;
  isRead: boolean;
  isNotificationSent: boolean;
  aiSummary?: string;
}

export interface NotificationSettings {
  slackEnabled: boolean;
  slackWebhookUrl: string;
  discordEnabled: boolean;
  discordWebhookUrl: string;
  emailEnabled: boolean;
  emailRecipient: string; // Target email (e.g. user's email)
  smtpHost?: string;
  smtpPort?: string;
  smtpUser?: string;
  smtpPass?: string;
  telegramEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  type: 'crawler' | 'notification' | 'system';
  status: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export interface AppConfig {
  intervalMinutes: number; // For simulated periodic pooling
  autoFetchEnabled: boolean;
}

export interface EmailRecord {
  id: string;
  recipient: string;
  subject: string;
  bodyHtml: string;
  sentAt: string;
  noticeTitle: string;
}

export interface DatabaseSchema {
  sources: NoticeSource[];
  notices: NoticeItem[];
  settings: NotificationSettings;
  logs: LogEntry[];
  config: AppConfig;
  sentEmails?: EmailRecord[];
}
