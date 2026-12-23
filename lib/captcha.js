import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { get, run } from './db';

// Number captcha for the panel login. The 5 digits are drawn as an SVG picture;
// the form carries a signed token (expiry.nonce.signature), so nothing is kept until it is used.
const TTL = 5 * 60_000;
const secret = async () => (await get("SELECT value FROM settings WHERE key = 'captcha_secret'")).value;
const sign = async (code, exp, nonce) => createHmac('sha256', await secret()).update(`${code}.${exp}.${nonce}`).digest('hex');

const COLORS = ['#1b4f72', '#7b241c', '#145a32', '#4a235a', '#784212', '#1f2d3d'];
const pick = (list) => list[randomInt(0, list.length)];

function picture(code) {
  const w = 150, h = 46;
  const lines = Array.from({ length: 6 }, () =>
    `<line x1="${randomInt(0, w)}" y1="${randomInt(0, h)}" x2="${randomInt(0, w)}" y2="${randomInt(0, h)}" stroke="${pick(COLORS)}" stroke-opacity=".45" stroke-width="${1 + randomInt(0, 2)}"/>`);
  const dots = Array.from({ length: 40 }, () =>
    `<circle cx="${randomInt(0, w)}" cy="${randomInt(0, h)}" r="1" fill="${pick(COLORS)}" fill-opacity=".5"/>`);
  const digits = [...code].map((d, i) => {
    const x = 16 + i * 27 + randomInt(-3, 4), y = 32 + randomInt(-5, 6);
    return `<text x="${x}" y="${y}" font-size="${26 + randomInt(0, 7)}" font-family="Georgia, serif" font-weight="bold" fill="${pick(COLORS)}" transform="rotate(${randomInt(-25, 26)} ${x} ${y})">${d}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#eef3f5"/>${dots.join('')}${digits.join('')}${lines.join('')}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

// { image, token } for a new captcha.
export async function newCaptcha() {
  const code = String(randomInt(0, 100_000)).padStart(5, '0');
  const exp = Date.now() + TTL;
  const nonce = randomBytes(8).toString('hex');
  return { image: picture(code), token: `${exp}.${nonce}.${await sign(code, exp, nonce)}` };
}

// null when the answer is right; else the message to show. A captcha works only once.
export async function checkCaptcha(token, answer) {
  const [exp, nonce, sig] = String(token ?? '').split('.');
  const code = String(answer ?? '').trim();
  if (!code) return 'Enter the captcha number';
  if (!exp || !nonce || !sig || Date.now() > Number(exp)) return 'Captcha expired. Enter the new one.';
  const want = Buffer.from(await sign(code, exp, nonce), 'hex');
  const got = Buffer.from(sig, 'hex');
  if (want.length !== got.length || !timingSafeEqual(want, got)) return 'Wrong captcha. Try again.';
  await run('DELETE FROM captcha_used WHERE expires_at < ?', Date.now());
  const { changes } = await run('INSERT OR IGNORE INTO captcha_used VALUES (?, ?)',
    createHash('sha256').update(token).digest('hex'), Number(exp));
  return changes ? null : 'Captcha already used. Enter the new one.';
}
