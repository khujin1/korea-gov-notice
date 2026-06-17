/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import { load } from 'cheerio';
import crypto from 'crypto';
import { NoticeItem, NoticeSource, DatabaseSchema } from '../types';
import { readDb, writeDb, addLog } from './db';
import { sendNotification } from './notifier';

/**
 * Creates a unique stable hash for a notice based on its title and link
 */
function generateId(title: string, link: string): string {
  const content = `${title}-${link}`;
  return crypto.createHash('sha256').update(content).digest('hex').substring(0, 16);
}

/**
 * Fetches content with proper request headers
 */
async function fetchWithHeaders(url: string, method: 'GET' | 'POST' = 'GET', body?: string, timeoutMs = 25000): Promise<string> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache'
  };

  if (method === 'POST') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: method === 'POST' ? body : undefined,
      signal: controller.signal
    });

    clearTimeout(id);

    if (!response.ok) {
      throw new Error(`HTTP Error Status: ${response.status} ${response.statusText}`);
    }

    return await response.text();
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
}

/**
 * Summarizes the notice content locally without external API/Gemini consumption.
 */
export async function summarizeWithAI(title: string, description: string): Promise<string> {
  try {
    const lines: string[] = [];
    const titleClean = title.trim();

    // Grouping core title points
    lines.push(`• <b>핵심 문서명:</b> ${titleClean}`);

    // Parse date contexts if available
    const dateRegex = /\d{1,2}월\s*\d{1,2}일|\d{4}[-./]\d{1,2}[-./]\d{1,2}/g;
    const combinedText = `${titleClean} ${description || ''}`;
    const matchedDates = combinedText.match(dateRegex);

    if (matchedDates && matchedDates.length > 0) {
      const uniqueDates = Array.from(new Set(matchedDates));
      lines.push(`• <b>관련 일정 정보:</b> 고시 공고문에 주요 일자(${uniqueDates.slice(0, 3).join(', ')})가 명시되어 있습니다.`);
    } else {
      lines.push(`• <b>신청 및 제출 일정:</b> 개별 공고 일정을 세부 참고하여 주시기 바랍니다.`);
    }

    // Capture first few contentful sentences from descriptions
    if (description && description.trim().length > 10) {
      const cleanDesc = description.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      const sentences = cleanDesc.split(/[.!?\n]/).map(s => s.trim()).filter(s => s.length > 6);
      
      if (sentences.length > 0) {
        const sentenceSummary = sentences.slice(0, 2).join('. ') + '.';
        lines.push(`• <b>상세 요약 설명:</b> ${sentenceSummary.substring(0, 120)}${sentenceSummary.length > 120 ? '...' : ''}`);
      } else {
        lines.push(`• <b>안내 사항:</b> 본 공무 고시의 신청 자격 조건, 서류 제출 방식 등을 첨부 문서를 통해 살펴보십시오.`);
      }
    } else {
      lines.push(`• <b>안내 사항:</b> 지원 세부 자격 요건 및 제출 가이드는 우측 바로가기 전용 링크를 클릭하시어 즉시 검토하실 수 있습니다.`);
    }

    return lines.join('\n');
  } catch (e: any) {
    return `• 요약 분석 중 오류가 발생했습니다: ${e.message}`;
  }
}

/**
 * Crawls a single notice source
 */
async function crawlSource(source: NoticeSource): Promise<Omit<NoticeItem, 'id' | 'isRead' | 'isNotificationSent' | 'crawledAt'>[]> {
  const items: Omit<NoticeItem, 'id' | 'isRead' | 'isNotificationSent' | 'crawledAt'>[] = [];
  
  addLog('crawler', 'info', `크롤링 시작: ${source.name}`);
  
  const content = await fetchWithHeaders(source.url, source.method || 'GET', source.body);

  if (source.type === 'rss') {
    const $ = load(content, { xmlMode: true });
    $('item').each((i, el) => {
      if (i >= 10) return; // Top 10 items

      const title = $(el).find('title').text().trim();
      let link = $(el).find('link').text().trim();
      const pubDate = $(el).find('pubDate').text().trim() || 
                      $(el).find('dc\\:date').text().trim() || 
                      $(el).find('date').text().trim();
      const desc = $(el).find('description').text().trim();

      if (title && link) {
        // Simple cleanup of HTML tags in description if any
        const cleanDesc = desc.replace(/<[^>]*>/g, '').substring(0, 300).trim();
        
        let dateFormatted = new Date().toLocaleDateString('ko-KR');
        if (pubDate) {
          try {
            dateFormatted = new Date(pubDate).toLocaleDateString('ko-KR');
          } catch (e) {
            // Match date regex like "2026-06-10"
            const match = pubDate.match(/\d{4}-\d{2}-\d{2}/);
            if (match) dateFormatted = match[0];
          }
        }

        items.push({
          sourceId: source.id,
          sourceName: source.name,
          title,
          link,
          date: dateFormatted,
          description: cleanDesc
        });
      }
    });
  } else {
    // HTML Scrape
    const $ = load(content);
    const parsedUrl = new URL(source.url);
    const selector = source.selector || '.board-list td.subject a, td.title a, .lst-board td.subject a, .subject a';

    $(selector).each((i, el) => {
      if (i >= 20) return; // Limit lists

      let title = $(el).attr('title') || $(el).text();
      title = title.trim().replace(/\s+/g, ' ');
      let href = $(el).attr('href');
      const onclick = $(el).attr('onclick');

      // Check if it is a detail link via searchDetail('12345') script
      if (onclick && onclick.includes('searchDetail')) {
        const match = onclick.match(/searchDetail\('(\d+)'\)/);
        if (match) {
          const detailId = match[1];
          href = `https://www.seongnam.go.kr/notice/publicNotice.do?menuIdx=1000499&not_ancmt_mgt_no=${detailId}`;
        }
      }

      if (title && href) {
        // Resolve absolute URL
        if (href.startsWith('/')) {
          href = `${parsedUrl.protocol}//${parsedUrl.host}${href}`;
        } else if (href.startsWith('?')) {
          href = `${source.url}${href}`;
        } else if (href.startsWith('#link')) {
          // Do nothing, already processed onclick
        } else if (!href.startsWith('http')) {
          const basePath = source.url.substring(0, source.url.lastIndexOf('/') + 1);
          href = `${basePath}${href}`;
        }

        // Search nearest row for date
        let dateFormatted = new Date().toLocaleDateString('ko-KR');
        const tr = $(el).closest('tr');
        if (tr.length > 0) {
          const dateRegex = /\d{4}[-./]\d{1,2}[-./]\d{1,2}/;
          tr.find('td').each((j, td) => {
            const tdText = $(td).text().trim();
            const match = tdText.match(dateRegex);
            if (match) {
              dateFormatted = match[0];
            }
          });
        }

        items.push({
          sourceId: source.id,
          sourceName: source.name,
          title,
          link: href,
          date: dateFormatted,
          description: ''
        });
      }
    });
  }

  addLog('crawler', 'success', `크롤링 완료: ${source.name} (발견: ${items.length}개)`);
  return items;
}

/**
 * Runs the crawl job for all enabled sources
 */
export async function runCrawlJob(): Promise<{ total: number; news: number }> {
  const db = readDb();
  let totalProcessed = 0;
  let newDiscovered = 0;

  addLog('crawler', 'info', '전체 대한민국 행정포털 고시·공지 모니터링 주기 시작');

  const enabledSources = db.sources.filter(s => s.enabled);
  const existingNoticeIds = new Set(db.notices.map(n => n.id));

  const allNewItems: NoticeItem[] = [];

  for (const source of enabledSources) {
    try {
      const fetchedItems = await crawlSource(source);
      totalProcessed += fetchedItems.length;

      for (const item of fetchedItems) {
        const id = generateId(item.title, item.link);
        
        if (!existingNoticeIds.has(id)) {
          // New Notice Discovered!
          newDiscovered++;
          
          let aiSummary: string | undefined;
          // Trigger zero-cost local core information crawler parser
          try {
            aiSummary = await summarizeWithAI(item.title, item.description || '');
          } catch (e) {
            console.error('Local core summary failed:', e);
          }

          const newNotice: NoticeItem = {
            ...item,
            id,
            crawledAt: new Date().toISOString(),
            isRead: false,
            isNotificationSent: false,
            aiSummary
          };

          allNewItems.push(newNotice);
        }
      }
    } catch (error: any) {
      console.error(`Error crawling ${source.name}:`, error);
      addLog('crawler', 'error', `${source.name} 크롤링 실패: ${error.message}`);
    }
  }

  if (allNewItems.length > 0) {
    // Append newest items to the top
    db.notices = [...allNewItems, ...db.notices];
    // Keep a maximum of 500 notices in historical memory
    if (db.notices.length > 500) {
      db.notices = db.notices.slice(0, 500);
    }
    writeDb(db);

    // Dispatch notifications!
    addLog('notification', 'info', `${allNewItems.length}개의 신규 고시공지에 대한 채널 전송을 시작합니다.`);
    
    // Read fresh settings
    const settings = db.settings;
    for (const notice of allNewItems) {
      try {
        await sendNotification(notice, settings);
        
        // Mark as sent
        const updatedDb = readDb();
        const storedNotice = updatedDb.notices.find(n => n.id === notice.id);
        if (storedNotice) {
          storedNotice.isNotificationSent = true;
          writeDb(updatedDb);
        }
      } catch (notifyErr: any) {
        console.error('Failed to notify for Notice:', notice.title, notifyErr);
      }
    }
  }

  addLog('crawler', 'info', `모니터링 조회 완료. 신규 발견: ${newDiscovered}개`);
  return { total: totalProcessed, news: newDiscovered };
}
