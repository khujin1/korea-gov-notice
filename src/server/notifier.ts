/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { NoticeItem, NotificationSettings, EmailRecord } from '../types';
import { addLog, readDb, writeDb } from './db';
import nodemailer from 'nodemailer';

/**
 * Sends a notification to configured and enabled channels
 */
export async function sendNotification(notice: NoticeItem, settings: NotificationSettings) {
  const promises: Promise<void>[] = [];

  if (settings.slackEnabled && settings.slackWebhookUrl) {
    promises.push(sendSlackNotification(notice, settings.slackWebhookUrl));
  }

  if (settings.discordEnabled && settings.discordWebhookUrl) {
    promises.push(sendDiscordNotification(notice, settings.discordWebhookUrl));
  }

  if (settings.telegramEnabled && settings.telegramBotToken && settings.telegramChatId) {
    promises.push(sendTelegramNotification(notice, settings.telegramBotToken, settings.telegramChatId));
  }

  if (settings.emailEnabled && settings.emailRecipient) {
    promises.push(sendEmailNotification(notice, settings.emailRecipient));
  }

  if (promises.length > 0) {
    await Promise.allSettled(promises);
  }
}

async function sendSlackNotification(notice: NoticeItem, webhookUrl: string) {
  try {
    const summaryText = notice.aiSummary ? `\n\n*핵심 내용 요약:*\n${notice.aiSummary}` : '';
    const payload = {
      text: `🔔 *새로운 행정고시·공지 알림*\n[${notice.sourceName}]`,
      attachments: [
        {
          color: '#3B82F6', // Blue accent
          title: notice.title,
          title_link: notice.link,
          text: `등록일: ${notice.date}${summaryText}\n바로가기: ${notice.link}`,
          footer: '행정포털 알림 서비스'
        }
      ]
    };

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error(`Slack responded with ${res.status}`);
    }
    
    addLog('notification', 'success', `Slack으로 새 알림 발송 완료: ${notice.title.substring(0, 30)}...`);
  } catch (error: any) {
    console.error('Slack notification error:', error);
    addLog('notification', 'error', `Slack 알림 실패: ${error.message}`);
  }
}

async function sendDiscordNotification(notice: NoticeItem, webhookUrl: string) {
  try {
    const summaryText = notice.aiSummary ? `\n\n**핵심 내용 요약:**\n${notice.aiSummary}` : '';
    const payload = {
      content: `🔔 **새로운 행정고시·공지 알림** - [${notice.sourceName}]`,
      embeds: [
        {
          title: notice.title,
          url: notice.link,
          description: `등록일: ${notice.date}${summaryText}`,
          color: 3447003, // Discord blue
          footer: {
            text: '행정포털 알림 서비스'
          }
        }
      ]
    };

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error(`Discord responded with ${res.status}`);
    }

    addLog('notification', 'success', `Discord로 새 알림 발송 완료: ${notice.title.substring(0, 30)}...`);
  } catch (error: any) {
    console.error('Discord notification error:', error);
    addLog('notification', 'error', `Discord 알림 실패: ${error.message}`);
  }
}

async function sendTelegramNotification(notice: NoticeItem, token: string, chatId: string) {
  try {
    // Helper to escape HTML characters safely
    const escapeHtml = (text: string) => {
      if (!text) return '';
      return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    };

    const titleEscaped = escapeHtml(notice.title);
    const sourceEscaped = escapeHtml(notice.sourceName);
    const dateEscaped = escapeHtml(notice.date);
    const summaryEscaped = notice.aiSummary ? escapeHtml(notice.aiSummary) : '';

    const summaryText = summaryEscaped ? `\n\n<b>📋 문서 핵심 내용 요약:</b>\n${summaryEscaped}` : '';
    const textMessage = `🔔 <b>새로운 행정고시·공고 알림</b>\n\n<b>• 출처:</b> ${sourceEscaped}\n<b>• 제목:</b> ${titleEscaped}\n<b>• 날짜:</b> ${dateEscaped}${summaryText}\n\n🔗 <a href="${notice.link}">원문 공고 바로가기</a>`;

    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: textMessage,
        parse_mode: 'HTML',
        disable_web_page_preview: false
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Telegram responded with status ${res.status}: ${errText}`);
    }

    addLog('notification', 'success', `Telegram으로 실시간 알림 발송을 완료했습니다: ${notice.title.substring(0, 30)}...`);
  } catch (error: any) {
    console.error('Telegram notification error:', error);
    addLog('notification', 'error', `Telegram 알림 실패: ${error.message}`);
  }
}

export async function sendEmailNotification(notice: NoticeItem, recipient: string) {
  try {
    console.log(`Sending email notification for "${notice.title}" to ${recipient}`);

    const emailHtml = `
<div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #E5E7EB; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); background-color: #ffffff;">
  <div style="background-color: #0F172A; color: #FFFFFF; padding: 24px 32px; text-align: left;">
    <h2 style="margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.025em; color: #F8FAFC;">행정포털 공지 알리미</h2>
    <p style="margin: 4px 0 0 0; font-size: 13px; color: #94A3B8;">설정하신 성남시청 공시·공고 실시간 알림 피드입니다.</p>
  </div>
  <div style="padding: 32px; background-color: #FFFFFF;">
    <span style="display: inline-block; padding: 4px 8px; background-color: #EFF6FF; color: #1D4ED8; font-size: 11px; font-weight: 600; border-radius: 6px; text-transform: uppercase;">성남시 고시·공고</span>
    <h1 style="font-size: 18px; line-height: 1.4; color: #111827; margin: 12px 0 4px 0; font-weight: 700;">${notice.title}</h1>
    <div style="font-size: 13px; color: #6B7280; margin-bottom: 24px;">등록일: ${notice.date} | 수집처(채널): 성남시청 고시공고</div>
    
    <div style="background-color: #F8FAFC; border-left: 4px solid #3B82F6; padding: 18px; margin-bottom: 24px; border-radius: 4px;">
      <h3 style="margin: 0 0 8px 0; font-size: 14px; color: #1E3A8A; font-weight: 600; display: flex; align-items: center; gap: 6px;">
        📋 문서 핵심 요약
      </h3>
      <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #334155; white-space: pre-line;">${notice.aiSummary || '• 본 공지의 요약정보가 제공되지 않습니다.'}</p>
    </div>

    <div style="font-size: 13px; color: #4B5563; line-height: 1.6; margin-bottom: 32px;">
      <h3 style="margin: 0 0 8px 0; font-size: 14px; color: #111827; font-weight: 600;">상세 정보</h3>
      <div style="background-color: #F9FAFB; padding: 12px; border-radius: 6px; color: #4B5563; font-size: 12.5px;">
        ${notice.description || '상세 공고 내용을 원문 링크에서 직접 확인할 수 있습니다.'}
      </div>
    </div>

    <a href="${notice.link}" target="_blank" style="display: block; text-align: center; background-color: #2563EB; color: #FFFFFF; text-decoration: none; padding: 11px 24px; border-radius: 8px; font-weight: 600; font-size: 13.5px; margin-bottom: 12px; transition: background-color 0.2s;">
      성남시청 원문 공고 바로가기
    </a>
  </div>
  <div style="background-color: #F8FAFC; padding: 20px 32px; text-align: center; border-top: 1px solid #F1F5F9; font-size: 11px; color: #94A3B8; line-height: 1.5;">
    본 메일은 행정포털 공지 알리미 서비스 설정에 따라 자동 발송되는 시뮬레이션 메일입니다.<br/>
    수신인: ${recipient} | 발송 장비: AI Studio Sandbox Node Client<br/>
    실제 이메일 연동 시스템 설정을 위해 SMTP 혹은 우편 전송 API 연동을 희망하시면 고객지원으로 문의바랍니다.
  </div>
</div>
`;

    const db = readDb();
    const newEmail: EmailRecord = {
      id: Math.random().toString(36).substring(2, 9),
      recipient,
      subject: `[알리미] ${notice.title}`,
      bodyHtml: emailHtml,
      sentAt: new Date().toISOString(),
      noticeTitle: notice.title
    };

    if (!db.sentEmails) {
      db.sentEmails = [];
    }
    db.sentEmails.unshift(newEmail);
    writeDb(db);

    // Dynamic Nodemailer integration based on user settings or env
    const settings = db.settings;
    const host = settings.smtpHost || process.env.SMTP_HOST;
    const port = settings.smtpPort || process.env.SMTP_PORT;
    const user = settings.smtpUser || process.env.SMTP_USER;
    const pass = settings.smtpPass || process.env.SMTP_PASS;

    let smtpStatusMessage = '가상 수신함(Virtual Inbox)에만 기록됨 (SMTP 미설정)';

    if (host && port && user && pass) {
      try {
        const secureConnection = port === '465';
        const transporter = nodemailer.createTransport({
          host,
          port: parseInt(port, 10),
          secure: secureConnection,
          auth: {
            user,
            pass
          },
          connectTimeout: 8000 // 8 second timeout to prevent blocking
        } as any);

        await transporter.sendMail({
          from: `"행정포털 알리미" <${user}>`,
          to: recipient,
          subject: `[알리미] ${notice.title}`,
          html: emailHtml
        });
        smtpStatusMessage = `실제 이메일(${recipient})로 발송 성공 완료!`;
        addLog('notification', 'success', `실제 이메일 발송 성공: ${recipient}`);
      } catch (err: any) {
        console.error('Nodemailer sending error:', err);
        smtpStatusMessage = `실제 이메일 발송 실패: ${err.message}`;
        addLog('notification', 'error', `SMTP 발송 실패 (${recipient}): ${err.message}`);
      }
    } else {
      addLog('notification', 'info', `현재 시뮬레이션용 가상 메일만 작동 중입니다. 'khujin@gmail.com' 등의 사용자 메일로 실제 수신을 원할 경우 [알람 수신/채널 설정] 탭 하단에서 SMTP(예: 네이버, 구글 App Password 등) 주소 정보들을 입력해 주세요.`);
    }

    addLog('notification', 'success', `수신인(${recipient}) 메일 알림 완료 - ${smtpStatusMessage}: ${notice.title.substring(0, 30)}...`);
  } catch (error: any) {
    console.error('Email notification error:', error);
    addLog('notification', 'error', `이메일 알림 실패: ${error.message}`);
  }
}
