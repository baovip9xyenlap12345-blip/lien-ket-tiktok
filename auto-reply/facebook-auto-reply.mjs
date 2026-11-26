// Tu dong tra loi binh luan tren Trang Facebook cua Bao Qua Tang.
//
// Cach hoat dong: moi lan chay, quet cac bai viet gan day cua Trang, tim binh luan
// cua khach ma Trang CHUA tra loi, roi tra loi cong khai ngay duoi binh luan bang noi
// dung trong config.json. Dang dat CHI tra loi tren fanpage; bat send_private_message
// trong config.json neu sau nay muon gui them tin nhan rieng vao Messenger.
// Khong luu trang thai o dau ca: "da tra loi hay chua" duoc doc thang tu Facebook,
// nen chay lai bao nhieu lan cung khong tra loi trung.
//
// Bien moi truong:
//   FB_PAGE_TOKEN  (bat buoc) token cua Trang, hoac token nguoi dung he thong (system user)
//   FB_PAGE_IDS    (tuy chon) chi chay cho cac Trang nay, cach nhau bang dau phay
//   DRY_RUN=1      (tuy chon) chay thu: chi dem, khong dang tra loi
//   FB_GRAPH_VERSION, FB_GRAPH_BASE (tuy chon, dung khi kiem thu)

import { readFile, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_CONFIG = {
  reply_messages: [],
  send_private_message: false,
  private_messages: [],
  max_posts: 25,
  include_ads_posts: true,
  max_comment_age_hours: 48,
  max_replies_per_run: 40,
  max_run_minutes: 7,
  delay_between_replies_ms: 2000,
  skip_risk_keywords: false,
  risk_keywords: [],
};

// Ma loi cua Facebook: token hong / het han, va bi gioi han tan suat.
const TOKEN_ERROR_CODES = new Set([102, 190]);
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80001]);
// Bi Facebook chan vi nghi spam: dung ngay, co thu tiep chi lam nang them.
const SPAM_BLOCK_CODES = new Set([368, 1390008]);

// Facebook chi cho gui 1 tin nhan rieng cho moi binh luan; gui lan 2 se bao ma nay.
const PRIVATE_ALREADY_SENT_CODES = new Set([10900]);
// Token/ung dung chua co quyen nhan tin (pages_messaging).
const PRIVATE_NO_PERMISSION_CODES = new Set([10, 200, 230]);

const COMMENT_PAGES_PER_POST = 5;
const REPLY_PAGES_PER_COMMENT = 5;
const MAX_CONSECUTIVE_FAILURES = 3;

export class GraphError extends Error {
  constructor(message, { code, subcode, status } = {}) {
    super(message);
    this.name = 'GraphError';
    this.code = code;
    this.subcode = subcode;
    this.status = status;
  }
}

function stripDiacritics(text) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
}

// Khach hay go khong dau ("khieu nai"), nen cum tu nhieu chu duoc so ca ban khong dau.
// Tu don (vd "phạt") chi so ban co dau, vi bo dau se trung nham ("phát").
export function findRiskKeyword(message, keywords) {
  if (!message) return null;
  const text = message.normalize('NFC').toLowerCase();
  const plain = stripDiacritics(text);
  for (const raw of keywords) {
    const keyword = String(raw).normalize('NFC').toLowerCase().trim();
    if (!keyword) continue;
    if (text.includes(keyword)) return keyword;
    if (keyword.includes(' ') && plain.includes(stripDiacritics(keyword))) return keyword;
  }
  return null;
}

export function createGraphClient({ token, fetchImpl = fetch, base, version }) {
  const root = `${base || 'https://graph.facebook.com'}/${version || 'v23.0'}`;

  async function request(method, target, params) {
    // `target` la duong dan (vd "/me") hoac nguyen mot URL "trang ke tiep" Facebook tra ve.
    const url = new URL(/^https?:/.test(target) ? target : root + target);
    // Token chi di trong header, khong bao gio nam trong URL, de khong lot vao log.
    url.searchParams.delete('access_token');
    const init = { method, headers: { Authorization: `Bearer ${token}` } };
    if (method === 'GET') {
      for (const [key, value] of Object.entries(params || {})) url.searchParams.set(key, value);
    } else if (method === 'POST_JSON') {
      init.method = 'POST';
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(params || {});
    } else {
      init.body = new URLSearchParams(params || {});
    }
    let response;
    try {
      response = await fetchImpl(url, init);
    } catch (error) {
      throw new GraphError(`Không kết nối được Facebook: ${error.cause?.code || error.message}`);
    }
    let body = null;
    try {
      body = await response.json();
    } catch {
      // Facebook tra ve thu khong phai JSON (vd loi 5xx) - xu ly ben duoi.
    }
    if (!response.ok || body?.error) {
      const error = body?.error || {};
      throw new GraphError(error.message || `Facebook trả về HTTP ${response.status}`, {
        code: error.code,
        subcode: error.error_subcode,
        status: response.status,
      });
    }
    return body;
  }

  return {
    get: (target, params) => request('GET', target, params),
    post: (target, params) => request('POST', target, params),
    postJson: (target, body) => request('POST_JSON', target, body),
  };
}

// Token dua vao co the la token Trang (1 trang) hoac token nguoi dung he thong (nhieu trang).
export async function resolvePages({ token, fetchImpl, base, version, onlyPageIds = [] }) {
  const graph = createGraphClient({ token, fetchImpl, base, version });
  const me = await graph.get('/me', { fields: 'id,name' });

  let pages = [];
  try {
    let page = await graph.get('/me/accounts', { fields: 'id,name,access_token', limit: '100' });
    for (let guard = 0; guard < 10 && page; guard += 1) {
      pages.push(...(page.data || []).filter((item) => item.access_token));
      page = page.paging?.next ? await graph.get(page.paging.next) : null;
    }
  } catch (error) {
    if (TOKEN_ERROR_CODES.has(error.code)) throw error;
    // Token Trang khong co canh /me/accounts -> chinh no la token cua 1 Trang.
  }
  if (pages.length === 0) pages = [{ id: me.id, name: me.name, access_token: token }];

  if (onlyPageIds.length > 0) pages = pages.filter((item) => onlyPageIds.includes(item.id));
  return pages.map((item) => ({ id: item.id, name: item.name, token: item.access_token }));
}

async function listPostIds(graph, pageId, config, stats) {
  const ids = new Set();
  const feed = await graph.get(`/${pageId}/feed`, { fields: 'id', limit: String(config.max_posts) });
  for (const post of feed.data || []) ids.add(post.id);

  if (config.include_ads_posts) {
    // Bai quang cao khong hien tren tuong nen khong nam trong /feed. Token thieu quyen
    // quang cao thi buoc nay loi - bo qua, van tra loi binh luan o bai thuong.
    try {
      const ads = await graph.get(`/${pageId}/ads_posts`, {
        fields: 'id',
        include_inline_create: 'true',
        limit: String(config.max_posts),
      });
      for (const post of ads.data || []) ids.add(post.id);
    } catch (error) {
      if (TOKEN_ERROR_CODES.has(error.code) || RATE_LIMIT_CODES.has(error.code)) throw error;
      stats.adsPostsUnavailable = true;
    }
  }
  return [...ids];
}

async function pageAlreadyReplied(graph, comment, pageId) {
  const fromPage = (reply) => reply.from?.id === pageId;
  const nested = comment.comments;
  if (!nested) return false;
  if ((nested.data || []).some(fromPage)) return true;

  let next = nested.paging?.next;
  for (let guard = 0; next && guard < REPLY_PAGES_PER_COMMENT; guard += 1) {
    const page = await graph.get(next);
    if ((page.data || []).some(fromPage)) return true;
    next = page.paging?.next;
  }
  // Chuoi tra loi qua dai, chua doc het: coi nhu da tra loi de khong bao gio dang trung.
  return Boolean(next);
}

async function collectPendingComments(graph, postId, pageId, cutoff, config, stats) {
  const pending = [];
  let page = await graph.get(`/${postId}/comments`, {
    filter: 'toplevel',
    order: 'reverse_chronological',
    limit: '50',
    fields: 'id,message,created_time,from{id},can_comment,comments.limit(50){from{id}}',
  });

  for (let guard = 0; page && guard < COMMENT_PAGES_PER_POST; guard += 1) {
    let reachedOld = false;
    for (const comment of page.data || []) {
      stats.scanned += 1;
      if (Date.parse(comment.created_time) < cutoff) {
        // Sap xep moi -> cu, nen gap binh luan qua han la phan con lai cung qua han.
        stats.tooOld += 1;
        reachedOld = true;
        break;
      }
      if (comment.from?.id === pageId) continue; // binh luan cua chinh Trang
      if (comment.can_comment === false) continue;
      if (await pageAlreadyReplied(graph, comment, pageId)) {
        stats.alreadyReplied += 1;
        continue;
      }
      if (findRiskKeyword(comment.message, config.risk_keywords)) {
        stats.riskFlagged += 1;
        if (config.skip_risk_keywords) continue;
      }
      pending.push(comment.id);
    }
    page = !reachedOld && page.paging?.next ? await graph.get(page.paging.next) : null;
  }
  return pending;
}

export function newStats() {
  return {
    posts: 0,
    scanned: 0,
    tooOld: 0,
    alreadyReplied: 0,
    riskFlagged: 0,
    pending: 0,
    replied: 0,
    privateSent: 0,
    privateFailed: 0,
    privateUnavailable: null,
    failed: 0,
    hitRunLimit: false,
    outOfTime: false,
    adsPostsUnavailable: false,
    stoppedBy: null,
  };
}

// Gui tin nhan rieng (Messenger) cho nguoi vua binh luan. Khong bao gio nem loi ra ngoai,
// tru loi token: nhan tin hong thi van phai tra loi cong khai duoc.
async function sendPrivateReply(graph, pageId, commentId, text, stats, state) {
  if (stats.privateUnavailable) return;
  try {
    await graph.postJson(`/${pageId}/messages`, {
      recipient: { comment_id: commentId },
      message: { text },
      messaging_type: 'RESPONSE',
    });
    stats.privateSent += 1;
    state.privateFailures = 0;
  } catch (error) {
    if (TOKEN_ERROR_CODES.has(error.code)) throw error;
    if (PRIVATE_ALREADY_SENT_CODES.has(error.code)) return; // lan chay truoc da gui roi
    stats.privateFailed += 1;
    state.privateFailures += 1;
    const detail = `${error.code ?? error.status ?? '?'}: ${error.message}`;
    if (PRIVATE_NO_PERMISSION_CODES.has(error.code)) stats.privateUnavailable = { reason: 'permission', detail };
    else if (RATE_LIMIT_CODES.has(error.code) || SPAM_BLOCK_CODES.has(error.code)) stats.privateUnavailable = { reason: 'limited', detail };
    else if (state.privateFailures >= MAX_CONSECUTIVE_FAILURES) stats.privateUnavailable = { reason: 'errors', detail };
  }
}

export async function runForPage({ page, config, fetchImpl, base, version, dryRun, now, sleep, budget, deadline = Infinity }) {
  const graph = createGraphClient({ token: page.token, fetchImpl, base, version });
  const stats = newStats();
  const cutoff = now - config.max_comment_age_hours * 3600 * 1000;
  let consecutiveFailures = 0;
  let messageIndex = 0;
  const privateState = { privateFailures: 0 };
  const privateMessages = config.private_messages.length > 0 ? config.private_messages : config.reply_messages;

  const postIds = await listPostIds(graph, page.id, config, stats);
  stats.posts = postIds.length;

  for (const postId of postIds) {
    let pending;
    try {
      pending = await collectPendingComments(graph, postId, page.id, cutoff, config, stats);
    } catch (error) {
      if (TOKEN_ERROR_CODES.has(error.code)) throw error;
      if (RATE_LIMIT_CODES.has(error.code)) {
        stats.stoppedBy = 'rate_limit';
        return stats;
      }
      // Mot bai loi (vd bai da xoa) khong duoc lam hong ca lan chay.
      stats.failed += 1;
      continue;
    }
    stats.pending += pending.length;

    for (const commentId of pending) {
      if (Date.now() >= deadline) {
        stats.outOfTime = true;
        return stats;
      }
      if (budget.remaining <= 0) {
        stats.hitRunLimit = true;
        return stats;
      }
      if (dryRun) continue;

      const message = config.reply_messages[messageIndex % config.reply_messages.length];
      const privateText = privateMessages[messageIndex % privateMessages.length];
      messageIndex += 1;
      // Nhan tin rieng TRUOC, tra loi cong khai SAU: cau tra loi cong khai chinh la dau
      // "da xu ly". Neu dung giua chung, lan sau lam lai va Facebook tu chan tin nhan trung.
      if (config.send_private_message) {
        await sendPrivateReply(graph, page.id, commentId, privateText, stats, privateState);
      }
      try {
        await graph.post(`/${commentId}/comments`, { message });
        stats.replied += 1;
        budget.remaining -= 1;
        consecutiveFailures = 0;
      } catch (error) {
        if (TOKEN_ERROR_CODES.has(error.code)) throw error;
        stats.failed += 1;
        consecutiveFailures += 1;
        if (RATE_LIMIT_CODES.has(error.code)) stats.stoppedBy = 'rate_limit';
        else if (SPAM_BLOCK_CODES.has(error.code)) stats.stoppedBy = 'spam_block';
        else if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) stats.stoppedBy = 'repeated_errors';
        if (stats.stoppedBy) {
          stats.lastError = `${error.code ?? error.status ?? '?'}: ${error.message}`;
          return stats;
        }
      }
      if (config.delay_between_replies_ms > 0) await sleep(config.delay_between_replies_ms);
    }
  }
  return stats;
}

export async function loadConfig(file = path.join(HERE, 'config.json')) {
  const config = { ...DEFAULT_CONFIG, ...JSON.parse(await readFile(file, 'utf8')) };
  const clean = (list) => (list || []).map((item) => String(item).trim()).filter(Boolean);
  config.reply_messages = clean(config.reply_messages);
  config.private_messages = clean(config.private_messages);
  if (config.reply_messages.length === 0) {
    throw new Error('config.json chưa có nội dung trả lời (reply_messages).');
  }
  return config;
}

const STOP_REASONS = {
  rate_limit: 'Facebook đang giới hạn tần suất - lần chạy sau sẽ làm tiếp.',
  spam_block: 'Facebook tạm chặn vì nghi spam - cần anh Bảo xem lại (giảm tần suất / thêm biến thể câu trả lời).',
  repeated_errors: 'Lỗi liên tiếp khi đăng trả lời - đã dừng để an toàn.',
};

const PRIVATE_REASONS = {
  permission: 'ứng dụng chưa có quyền nhắn tin (pages_messaging) - xem mục "Tin nhắn riêng" trong HUONG-DAN.md. Vẫn trả lời công khai bình thường.',
  limited: 'Facebook đang giới hạn việc nhắn tin - vẫn trả lời công khai, lần chạy sau thử lại.',
  errors: 'lỗi liên tiếp khi nhắn tin - vẫn trả lời công khai bình thường.',
};

function summarize(pageName, stats, dryRun, sendsPrivate) {
  const lines = [
    `### ${pageName}${dryRun ? ' (CHẠY THỬ - không đăng gì)' : ''}`,
    `- Bài viết đã quét: ${stats.posts}`,
    `- Bình luận đã xem: ${stats.scanned}`,
    `- Đã trả lời trên fanpage lần này: ${stats.replied}`,
    `- Đã có trả lời từ trước: ${stats.alreadyReplied}`,
  ];
  if (dryRun) lines.push(`- Sẽ trả lời nếu chạy thật: ${stats.pending}`);
  if (sendsPrivate) lines.push(`- Đã gửi tin nhắn riêng lần này: ${stats.privateSent}`);
  if (stats.riskFlagged) lines.push(`- CẦN ANH XEM (bình luận có từ khóa rủi ro như khiếu nại, bồi thường): ${stats.riskFlagged}`);
  if (stats.privateFailed) lines.push(`- Tin nhắn riêng gửi không được: ${stats.privateFailed}`);
  if (stats.privateUnavailable) lines.push(`- TIN NHẮN RIÊNG CHƯA CHẠY: ${PRIVATE_REASONS[stats.privateUnavailable.reason]} (${stats.privateUnavailable.detail})`);
  if (stats.failed) lines.push(`- Lỗi: ${stats.failed}`);
  if (stats.hitRunLimit) lines.push('- Đã chạm trần số trả lời mỗi lần chạy - phần còn lại sẽ làm ở lần sau.');
  if (stats.outOfTime) lines.push('- Hết thời gian của lần chạy này - phần còn lại sẽ làm ở lần sau.');
  if (stats.adsPostsUnavailable) lines.push('- Chưa đọc được bài quảng cáo (token thiếu quyền quảng cáo) - chỉ trả lời bài thường.');
  if (stats.stoppedBy) lines.push(`- DỪNG SỚM: ${STOP_REASONS[stats.stoppedBy]}${stats.lastError ? ` (${stats.lastError})` : ''}`);
  return lines.join('\n');
}

export async function main(env = process.env, { fetchImpl = fetch, log = console.log } = {}) {
  const token = (env.FB_PAGE_TOKEN || '').trim();
  if (!token) {
    log('Chưa cài FB_PAGE_TOKEN nên chưa chạy. Xem auto-reply/HUONG-DAN.md.');
    return 0;
  }
  const dryRun = ['1', 'true'].includes(String(env.DRY_RUN || '').toLowerCase());
  const base = env.FB_GRAPH_BASE;
  const version = env.FB_GRAPH_VERSION;
  const onlyPageIds = (env.FB_PAGE_IDS || '').split(',').map((item) => item.trim()).filter(Boolean);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  let exitCode = 0;
  const report = [];
  try {
    const config = await loadConfig(env.AUTO_REPLY_CONFIG || undefined);
    const pages = await resolvePages({ token, fetchImpl, base, version, onlyPageIds });
    if (pages.length === 0) throw new Error('Token không quản lý Trang nào (hoặc FB_PAGE_IDS không khớp).');

    report.push(`**Số fanpage đang chạy: ${pages.length}** — ${pages.map((item) => item.name || item.id).join(', ')}`);

    // Moi lan chay bat dau tu mot fanpage khac nhau (xoay vong), de khi nhieu fanpage ma
    // het gio giua chung thi khong fanpage nao bi bo doi mai.
    const startedAt = Date.now();
    const deadline = startedAt + config.max_run_minutes * 60 * 1000;
    const offset = Math.floor(startedAt / (5 * 60 * 1000)) % pages.length;
    const ordered = [...pages.slice(offset), ...pages.slice(0, offset)];

    for (const page of ordered) {
      const name = page.name || page.id;
      if (Date.now() >= deadline) {
        report.push(`### ${name}\n- Chưa tới lượt trong lần chạy này (hết thời gian) - lần sau sẽ được ưu tiên.`);
        continue;
      }
      try {
        // Tran so tra loi tinh RIENG cho tung fanpage, fanpage dong khach khong an phan fanpage khac.
        const budget = { remaining: config.max_replies_per_run };
        const stats = await runForPage({ page, config, fetchImpl, base, version, dryRun, now: Date.now(), sleep, budget, deadline });
        report.push(summarize(name, stats, dryRun, config.send_private_message));
        // Bao do (GitHub gui email) khi can nguoi xem: bi chan spam, hoac loi ma khong tra loi duoc gi.
        if (stats.stoppedBy === 'spam_block' || stats.stoppedBy === 'repeated_errors') exitCode = 1;
      } catch (error) {
        // Mot fanpage loi (vd thieu quyen rieng fanpage do) khong duoc lam dung cac fanpage con lai.
        exitCode = 1;
        report.push(`### ${name}\n- LỖI, fanpage này chưa được xử lý: ${error.code ?? error.status ?? ''} ${error.message}`.trimEnd());
      }
    }
  } catch (error) {
    exitCode = 1;
    report.push(
      TOKEN_ERROR_CODES.has(error.code)
        ? `### LỖI TOKEN\nToken Facebook đã hết hạn hoặc bị thu hồi. Tạo token mới rồi cập nhật secret FB_PAGE_TOKEN (xem auto-reply/HUONG-DAN.md).\nChi tiết: ${error.message}`
        : `### LỖI\n${error.message}`,
    );
  }

  const text = report.join('\n\n');
  log(text);
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${text}\n`);
  return exitCode;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
