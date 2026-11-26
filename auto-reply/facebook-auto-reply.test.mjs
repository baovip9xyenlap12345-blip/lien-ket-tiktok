// Kiem thu bang mot "Facebook gia" chay ngay tren may: node --test auto-reply/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { main, findRiskKeyword, loadConfig } from './facebook-auto-reply.mjs';

const PAGE = { id: 'P1', name: 'Bao Qua Tang', access_token: 'PAGE_TOKEN' };
const PAGE2 = { id: 'P2', name: 'Trang thu hai', access_token: 'PAGE2_TOKEN' };
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600 * 1000).toISOString();

function comment(id, { from, message = 'Giá bao nhiêu shop?', age = 1, replies = [], canComment = true } = {}) {
  return { id, from, message, created_time: hoursAgo(age), can_comment: canComment, replies };
}

// Dung may chu gia lap cac canh Graph API ma script dung toi.
async function startFakeGraph(world) {
  const calls = world.calls ||= { posts: [], messages: [], order: [], tokensInUrl: 0, badAuth: 0 };
  const tokenOwner = (token) => {
    if (token === 'USER_TOKEN') return { id: 'U1', name: 'Nguoi dung he thong', user: true };
    return [PAGE, PAGE2].find((item) => item.access_token === token) || null;
  };
  const findComment = (id) => {
    for (const post of Object.values(world.posts)) {
      const found = post.find((item) => item.id === id);
      if (found) return found;
    }
    return null;
  };
  const paginate = (items, url, limit) => {
    const offset = Number(url.searchParams.get('offset') || 0);
    const body = { data: items.slice(offset, offset + limit) };
    if (offset + limit < items.length) {
      const next = new URL(url);
      next.searchParams.set('offset', String(offset + limit));
      body.paging = { next: next.toString() };
    }
    return body;
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const fail = (status, code, message) => send(status, { error: { code, message } });

    if (url.searchParams.has('access_token')) calls.tokensInUrl += 1;
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const owner = tokenOwner(token);
    if (!owner || world.revoked) {
      calls.badAuth += 1;
      return fail(400, 190, 'Error validating access token');
    }

    const parts = url.pathname.split('/').filter(Boolean).slice(1); // bo "v23.0"
    const [node, edge] = parts;

    if (req.method === 'POST' && edge === 'messages') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      assert.match(req.headers['content-type'], /application\/json/);
      const body = JSON.parse(raw);
      const commentId = body.recipient?.comment_id;
      if (node !== owner.id || !findComment(commentId)) return fail(400, 100, 'Invalid recipient');
      if (world.failMessageCode) return fail(400, world.failMessageCode, 'Simulated messaging failure');
      if ((world.unreachable || []).includes(commentId)) return fail(400, 551, 'This person is not available right now');
      if (calls.messages.some((item) => item.commentId === commentId)) return fail(400, 10900, 'Activity already replied to');
      calls.messages.push({ commentId, text: body.message?.text, pageId: owner.id });
      calls.order.push(`msg:${commentId}`);
      return send(200, { recipient_id: 'psid', message_id: `m${calls.messages.length}` });
    }

    if (req.method === 'POST' && edge === 'comments') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      const message = new URLSearchParams(raw).get('message');
      const target = findComment(node);
      if (!target) return fail(400, 100, 'Unsupported post request');
      if (world.failReplyCode) return fail(400, world.failReplyCode, 'Simulated failure');
      if (world.failReplyOnce) {
        world.failReplyOnce = false;
        return fail(500, 2, 'Temporary failure');
      }
      calls.order.push(`reply:${node}`);
      target.replies.push({ from: { id: owner.id } });
      calls.posts.push({ commentId: node, message, pageId: owner.id });
      return send(200, { id: `${node}_reply${calls.posts.length}` });
    }

    if (node === 'me' && !edge) return send(200, { id: owner.id, name: owner.name });
    if (node === 'me' && edge === 'accounts') {
      if (!owner.user) return fail(400, 100, 'Tried accessing nonexisting field (accounts)');
      return send(200, { data: [PAGE, PAGE2] });
    }
    if (edge === 'feed' && (world.brokenPages || []).includes(node)) {
      return fail(403, 10, 'This endpoint requires the pages_read_engagement permission');
    }
    if (edge === 'feed') {
      return send(200, { data: (world.feed[node] || []).map((id) => ({ id })) });
    }
    if (edge === 'ads_posts') {
      if (!world.adsPosts) return fail(400, 200, 'Requires ads permission');
      return send(200, { data: (world.adsPosts[node] || []).map((id) => ({ id })) });
    }
    if (edge === 'comments' && world.posts[node]) {
      const sorted = [...world.posts[node]].sort((a, b) => b.created_time.localeCompare(a.created_time));
      const body = paginate(sorted, url, Number(url.searchParams.get('limit') || 25));
      body.data = body.data.map((item) => {
        const out = { id: item.id, message: item.message, created_time: item.created_time, can_comment: item.can_comment };
        if (item.from) out.from = item.from;
        if (item.replies.length > 0) {
          const nestedUrl = new URL(`/v23.0/${item.id}/comments`, url);
          nestedUrl.searchParams.set('limit', '50');
          out.comments = paginate(item.replies, nestedUrl, 50);
        }
        return out;
      });
      return send(200, body);
    }
    if (edge === 'comments' && findComment(node)) {
      return send(200, paginate(findComment(node).replies, url, Number(url.searchParams.get('limit') || 50)));
    }
    return fail(404, 803, `Unknown path ${url.pathname}`);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { calls, base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

async function run(world, { token = 'PAGE_TOKEN', config = {}, env = {} } = {}) {
  const graph = await startFakeGraph(world);
  const dir = await mkdtemp(path.join(tmpdir(), 'auto-reply-'));
  const configFile = path.join(dir, 'config.json');
  await writeFile(
    configFile,
    JSON.stringify({
      reply_messages: ['Cảm ơn Anh Chị, liên hệ 0876123333'],
      send_private_message: true,
      delay_between_replies_ms: 0,
      risk_keywords: ['khiếu nại', 'phạt'],
      ...config,
    }),
  );
  const lines = [];
  try {
    const exitCode = await main(
      { FB_PAGE_TOKEN: token, FB_GRAPH_BASE: graph.base, AUTO_REPLY_CONFIG: configFile, ...env },
      { log: (text) => lines.push(text) },
    );
    return { exitCode, output: lines.join('\n'), calls: graph.calls };
  } finally {
    graph.close();
  }
}

const customer = { id: 'C1' };
const pageAuthor = { id: 'P1' };

test('tra loi binh luan khach chua duoc tra loi, bo qua cac truong hop con lai', async () => {
  const world = {
    feed: { P1: ['post1'] },
    posts: {
      post1: [
        comment('c_new'), // khach, chua ai tra loi, Facebook an danh tinh (khong co from)
        comment('c_named', { from: customer }),
        comment('c_done', { from: customer, replies: [{ from: customer }, { from: pageAuthor }] }),
        comment('c_page', { from: pageAuthor }), // binh luan cua chinh Trang
        comment('c_old', { from: customer, age: 100 }), // qua 48 gio
        comment('c_locked', { from: customer, canComment: false }),
        comment('c_risk', { from: customer, message: 'Tôi muốn KHIẾU NẠI đơn hàng' }),
        comment('c_risk2', { from: customer, message: 'toi se khieu nai shop' }),
        comment('c_customer_thread', { from: customer, replies: [{ from: { id: 'C2' } }] }),
      ],
    },
  };
  const { exitCode, calls, output } = await run(world, { config: { skip_risk_keywords: true } });

  assert.equal(exitCode, 0);
  assert.deepEqual(calls.posts.map((item) => item.commentId).sort(), ['c_customer_thread', 'c_named', 'c_new']);
  assert.deepEqual(calls.messages.map((item) => item.commentId).sort(), ['c_customer_thread', 'c_named', 'c_new']);
  assert.ok(calls.posts.every((item) => item.message === 'Cảm ơn Anh Chị, liên hệ 0876123333'));
  assert.equal(calls.tokensInUrl, 0, 'token khong duoc nam trong URL');
  assert.match(output, /CẦN ANH XEM.*: 2/);
});

test('chay lai khong tra loi trung', async () => {
  const world = { feed: { P1: ['post1'] }, posts: { post1: [comment('c1'), comment('c2')] } };
  await run(world);
  assert.equal(world.calls.posts.length, 2);
  assert.equal(world.calls.messages.length, 2);
  const second = await run(world);
  assert.equal(world.calls.posts.length, 2);
  assert.equal(world.calls.messages.length, 2);
  assert.match(second.output, /Đã có trả lời từ trước: 2/);
});

test('chay thu (DRY_RUN) chi dem, khong dang gi', async () => {
  const world = { feed: { P1: ['post1'] }, posts: { post1: [comment('c1'), comment('c2')] } };
  const { calls, output, exitCode } = await run(world, { env: { DRY_RUN: '1' } });
  assert.equal(exitCode, 0);
  assert.equal(calls.posts.length, 0);
  assert.equal(calls.messages.length, 0);
  assert.match(output, /Sẽ trả lời nếu chạy thật: 2/);
});

test('ton trong tran so tra loi moi lan chay, lan sau lam not', async () => {
  const world = {
    feed: { P1: ['post1'] },
    posts: { post1: Array.from({ length: 5 }, (_, index) => comment(`c${index}`)) },
  };
  const first = await run(world, { config: { max_replies_per_run: 3 } });
  assert.equal(world.calls.posts.length, 3);
  assert.equal(world.calls.messages.length, 3);
  assert.match(first.output, /chạm trần/);
  await run(world, { config: { max_replies_per_run: 3 } });
  assert.equal(world.calls.posts.length, 5);
  assert.equal(world.calls.messages.length, 5);
});

test('doc het nhieu trang binh luan va nhieu trang tra loi long nhau', async () => {
  const manyReplies = Array.from({ length: 120 }, () => ({ from: { id: 'C9' } }));
  manyReplies.push({ from: pageAuthor }); // tra loi cua Trang nam o trang thu 3
  const world = {
    feed: { P1: ['post1'] },
    posts: {
      post1: [
        ...Array.from({ length: 70 }, (_, index) => comment(`c${index}`, { age: 1 + index / 100 })),
        comment('c_long_thread', { replies: manyReplies, age: 3 }),
      ],
    },
  };
  const { calls } = await run(world, { config: { max_replies_per_run: 500 } });
  assert.equal(calls.posts.length, 70);
  assert.ok(!calls.posts.some((item) => item.commentId === 'c_long_thread'));
});

test('quet ca bai quang cao; thieu quyen quang cao thi van chay bai thuong', async () => {
  const posts = { post1: [comment('c1')], ad1: [comment('c_ad')] };
  const withAds = await run({ feed: { P1: ['post1'] }, adsPosts: { P1: ['ad1', 'post1'] }, posts });
  assert.deepEqual(withAds.calls.posts.map((item) => item.commentId).sort(), ['c1', 'c_ad']);

  const noAds = await run({ feed: { P1: ['post1'] }, posts: { post1: [comment('c1')] } });
  assert.equal(noAds.exitCode, 0);
  assert.equal(noAds.calls.posts.length, 1);
  assert.match(noAds.output, /Chưa đọc được bài quảng cáo/);
});

test('token nguoi dung he thong: chay cho moi Trang, moi Trang dung token rieng', async () => {
  const world = {
    feed: { P1: ['post1'], P2: ['post2'] },
    posts: { post1: [comment('c1')], post2: [comment('c2', { from: pageAuthor })] },
  };
  const all = await run(world, { token: 'USER_TOKEN' });
  assert.deepEqual(
    all.calls.posts.map((item) => `${item.pageId}:${item.commentId}`).sort(),
    ['P1:c1', 'P2:c2'], // voi Trang P2 thi binh luan cua P1 la binh luan cua "khach"
  );

  const world2 = { feed: { P1: ['post1'], P2: ['post2'] }, posts: { post1: [comment('c1')], post2: [comment('c2')] } };
  const onlyOne = await run(world2, { token: 'USER_TOKEN', env: { FB_PAGE_IDS: 'P2' } });
  assert.deepEqual(onlyOne.calls.posts.map((item) => item.commentId), ['c2']);
});

test('token hong -> bao loi ro rang va thoat ma 1 (de GitHub gui email)', async () => {
  const world = { revoked: true, feed: {}, posts: {} };
  const { exitCode, output, calls } = await run(world);
  assert.equal(exitCode, 1);
  assert.match(output, /LỖI TOKEN/);
  assert.equal(calls.posts.length, 0);
});

test('bi Facebook chan vi nghi spam -> dung ngay, thoat ma 1', async () => {
  const world = { failReplyCode: 368, feed: { P1: ['post1'] }, posts: { post1: [comment('c1'), comment('c2'), comment('c3')] } };
  const { exitCode, output } = await run(world);
  assert.equal(exitCode, 1);
  assert.match(output, /nghi spam/);
  assert.match(output, /Lỗi: 1\n/); // dung sau loi dau tien, khong thu tiep
});

test('chua cai token -> khong lam gi, khong bao loi', async () => {
  const lines = [];
  const exitCode = await main({}, { log: (text) => lines.push(text) });
  assert.equal(exitCode, 0);
  assert.match(lines.join('\n'), /Chưa cài FB_PAGE_TOKEN/);
});

test('nhan dien tu khoa rui ro', () => {
  const keywords = ['khiếu nại', 'phạt', 'hóa đơn sai'];
  assert.equal(findRiskKeyword('Shop làm ăn kiểu gì, tôi KHIẾU NẠI', keywords), 'khiếu nại');
  assert.equal(findRiskKeyword('hoa don sai roi shop oi', keywords), 'hóa đơn sai');
  assert.equal(findRiskKeyword('bị phạt hợp đồng thì sao', keywords), 'phạt');
  assert.equal(findRiskKeyword('bên em phát hành hóa đơn không', keywords), null); // "phát" khong phai "phạt"
  assert.equal(findRiskKeyword('Giá bao nhiêu shop? ib em', keywords), null);
  assert.equal(findRiskKeyword(undefined, keywords), null);
});

test('mac dinh: binh luan gi cung nhan tin rieng + tra loi cong khai, ke ca co tu khoa rui ro', async () => {
  const world = {
    feed: { P1: ['post1'] },
    posts: { post1: [comment('c1', { message: '.' }), comment('c2', { message: 'tôi muốn khiếu nại' })] },
  };
  const { exitCode, calls, output } = await run(world);
  assert.equal(exitCode, 0);
  assert.deepEqual(calls.posts.map((item) => item.commentId).sort(), ['c1', 'c2']);
  assert.deepEqual(calls.messages.map((item) => item.commentId).sort(), ['c1', 'c2']);
  assert.ok(calls.messages.every((item) => item.text === 'Cảm ơn Anh Chị, liên hệ 0876123333' && item.pageId === 'P1'));
  // Voi moi binh luan: nhan tin truoc, tra loi cong khai sau.
  for (const id of ['c1', 'c2']) assert.ok(calls.order.indexOf(`msg:${id}`) < calls.order.indexOf(`reply:${id}`));
  assert.match(output, /Đã gửi tin nhắn riêng lần này: 2/);
  assert.match(output, /CẦN ANH XEM.*: 1/);
});

test('noi dung tin nhan rieng co the khac noi dung tra loi cong khai', async () => {
  const world = { feed: { P1: ['post1'] }, posts: { post1: [comment('c1')] } };
  const { calls } = await run(world, { config: { private_messages: ['Em chào Anh Chị, em gọi tư vấn nhé'] } });
  assert.equal(calls.messages[0].text, 'Em chào Anh Chị, em gọi tư vấn nhé');
  assert.equal(calls.posts[0].message, 'Cảm ơn Anh Chị, liên hệ 0876123333');
});

test('tat nhan tin rieng (send_private_message=false) thi chi tra loi cong khai', async () => {
  const world = { feed: { P1: ['post1'] }, posts: { post1: [comment('c1')] } };
  const { calls } = await run(world, { config: { send_private_message: false } });
  assert.equal(calls.messages.length, 0);
  assert.equal(calls.posts.length, 1);
});

test('chua co quyen nhan tin: van tra loi cong khai, bao ro, khong thu nhan tin tiep', async () => {
  const world = {
    failMessageCode: 200,
    feed: { P1: ['post1'] },
    posts: { post1: [comment('c1'), comment('c2'), comment('c3')] },
  };
  const { exitCode, calls, output } = await run(world);
  assert.equal(exitCode, 0);
  assert.equal(calls.posts.length, 3);
  assert.equal(calls.messages.length, 0);
  assert.match(output, /TIN NHẮN RIÊNG CHƯA CHẠY.*pages_messaging/);
  assert.match(output, /Tin nhắn riêng gửi không được: 1\n/); // dung thu sau lan dau
});

test('mot khach khong nhan duoc tin: van tra loi cong khai cho khach do va nhan tin cho khach khac', async () => {
  const world = {
    unreachable: ['c2'],
    feed: { P1: ['post1'] },
    posts: { post1: [comment('c1'), comment('c2'), comment('c3')] },
  };
  const { calls, output } = await run(world);
  assert.deepEqual(calls.messages.map((item) => item.commentId).sort(), ['c1', 'c3']);
  assert.equal(calls.posts.length, 3);
  assert.doesNotMatch(output, /TIN NHẮN RIÊNG CHƯA CHẠY/);
});

test('nhan tin xong ma tra loi cong khai loi: lan sau lam not, khong nhan tin trung', async () => {
  const world = { failReplyOnce: true, feed: { P1: ['post1'] }, posts: { post1: [comment('c1')] } };
  await run(world);
  assert.equal(world.calls.messages.length, 1);
  assert.equal(world.calls.posts.length, 0);
  const second = await run(world);
  assert.equal(world.calls.messages.length, 1, 'khong gui tin nhan lan 2');
  assert.equal(world.calls.posts.length, 1);
  assert.doesNotMatch(second.output, /Tin nhắn riêng gửi không được/);
});

test('cau hinh that: chi tra loi tren fanpage, dung noi dung anh Bao duyet, khong nhan tin rieng', async () => {
  const config = await loadConfig();
  assert.equal(config.send_private_message, false);
  assert.equal(config.skip_risk_keywords, false);
  assert.deepEqual(config.reply_messages, [
    'Cảm ơn Anh Chị đã quan tâm đến sản phẩm bên em, Anh Chị để lại SĐT hoặc liên hệ 0876123333',
  ]);

  const graph = await startFakeGraph({
    feed: { P1: ['post1'] },
    posts: { post1: [comment('c1', { message: '.' }), comment('c2', { message: 'giá?' })] },
  });
  const lines = [];
  try {
    // Khong truyen AUTO_REPLY_CONFIG -> dung dung file auto-reply/config.json se chay tren GitHub.
    const exitCode = await main({ FB_PAGE_TOKEN: 'PAGE_TOKEN', FB_GRAPH_BASE: graph.base }, { log: (text) => lines.push(text) });
    assert.equal(exitCode, 0);
  } finally {
    graph.close();
  }
  assert.equal(graph.calls.messages.length, 0);
  assert.deepEqual(graph.calls.posts.map((item) => item.commentId).sort(), ['c1', 'c2']);
  assert.ok(graph.calls.posts.every((item) => item.message === config.reply_messages[0]));
  assert.match(lines.join('\n'), /Đã trả lời trên fanpage lần này: 2/);
  assert.doesNotMatch(lines.join('\n'), /tin nhắn riêng/i);
});

test('nhieu fanpage: tran tra loi tinh rieng tung fanpage, bao cao liet ke du cac fanpage', async () => {
  const world = {
    feed: { P1: ['post1'], P2: ['post2'] },
    posts: {
      post1: Array.from({ length: 4 }, (_, index) => comment(`a${index}`)),
      post2: Array.from({ length: 4 }, (_, index) => comment(`b${index}`)),
    },
  };
  const { calls, output } = await run(world, { token: 'USER_TOKEN', config: { max_replies_per_run: 3, send_private_message: false } });
  const perPage = (id) => calls.posts.filter((item) => item.pageId === id).length;
  assert.equal(perPage('P1'), 3);
  assert.equal(perPage('P2'), 3);
  assert.match(output, /Số fanpage đang chạy: 2/);
  assert.match(output, /### Bao Qua Tang/);
  assert.match(output, /### Trang thu hai/);
});

test('mot fanpage loi khong lam dung cac fanpage con lai', async () => {
  const world = {
    feed: { P2: ['post2'] }, // P1 khong co feed -> gia lap loi rieng cua P1
    brokenPages: ['P1'],
    posts: { post2: [comment('b1')] },
  };
  const { exitCode, calls, output } = await run(world, { token: 'USER_TOKEN', config: { send_private_message: false } });
  assert.equal(exitCode, 1, 'co fanpage loi thi phai bao do de anh Bao biet');
  assert.deepEqual(calls.posts.map((item) => `${item.pageId}:${item.commentId}`), ['P2:b1']);
  assert.match(output, /### Bao Qua Tang\n- LỖI, fanpage này chưa được xử lý/);
});

test('het thoi gian giua chung: dung em, fanpage chua toi luot duoc bao ro', async () => {
  const world = {
    feed: { P1: ['post1'], P2: ['post2'] },
    posts: { post1: [comment('a1')], post2: [comment('b1')] },
  };
  const { exitCode, calls, output } = await run(world, { token: 'USER_TOKEN', config: { max_run_minutes: 0 } });
  assert.equal(exitCode, 0);
  assert.equal(calls.posts.length, 0);
  assert.equal((output.match(/Chưa tới lượt trong lần chạy này/g) || []).length, 2);
});
