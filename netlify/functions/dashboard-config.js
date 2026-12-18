// ダッシュボードの設定（年度ごとのスプレッドシートなど）を全端末で共有するための関数
// 保存先：Netlify Blobs。読み込みは誰でも可、保存には管理パスワード（環境変数 ADMIN_PASSWORD）が必要
const { getStore, connectLambda } = require('@netlify/blobs');

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
const json = (statusCode, obj) => ({ statusCode, headers, body: JSON.stringify(obj) });
const KEY = 'dashboard-config';

exports.handler = async (event) => {
  try {
    connectLambda(event);
    const store = getStore('lm-settings');

    if (event.httpMethod === 'GET') {
      const saved = await store.get(KEY, { type: 'json' }).catch(() => null);
      return json(200, saved || { config: null });
    }
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method Not Allowed' });

    if (!process.env.ADMIN_PASSWORD) return json(500, { error: 'Netlifyの環境変数 ADMIN_PASSWORD が未設定です。' });
    let body = {};
    try { body = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: '送信内容が不正です。' }); }
    if (body.password !== process.env.ADMIN_PASSWORD) {
      await new Promise((r) => setTimeout(r, 1500)); // 総当たり対策
      return json(401, { error: '管理パスワードが違います' });
    }
    const config = body.config;
    if (!config || typeof config !== 'object' || !Array.isArray(config.fy_settings)) return json(400, { error: '設定の形式が不正です。' });
    if (JSON.stringify(config).length > 50000) return json(400, { error: '設定が大きすぎます。' });

    const updatedAt = new Date().toISOString();
    await store.setJSON(KEY, { config: { ...config, updatedAt }, updatedAt });
    return json(200, { ok: true, updatedAt });
  } catch (err) {
    return json(500, { error: err.message || String(err) });
  }
};
