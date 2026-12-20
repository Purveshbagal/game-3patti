// JSON API used by the Flutter game. Every call is POST /api/game/<action>.
// All actions except login need the header  Authorization: Bearer <token>.
import * as game from '@/lib/game';

const actions = {
  me: (s) => game.state(s.me.id),
  logout: game.logout,
  receive: game.receive,
  reject: game.reject,
  'cancel-sent': game.cancelSent,
  send: game.send,
  password: game.changePassword,
  'round-start': game.startRound,
  bet: game.bet,
  'cancel-bets': game.cancelBets,
  reveal: game.reveal,
};

export async function POST(request, { params }) {
  const { action } = await params;
  try {
    const body = await request.json().catch(() => ({}));
    if (action === 'login') return Response.json(await game.login(body));
    const handler = actions[action];
    if (!handler) return Response.json({ error: 'Not found' }, { status: 404 });
    return Response.json(await handler(await game.auth(request), body));
  } catch (e) {
    if (e instanceof game.ApiError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: 'Server error. Try again.' }, { status: 500 });
  }
}
