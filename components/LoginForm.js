'use client';
import { startTransition, useActionState, useRef, useState } from 'react';
import { Icon } from './icons';
import PasswordInput from './PasswordInput';

// Login with a number captcha. A failed try brings a new captcha and clears the box.
export default function LoginForm({ login, refresh, captcha: first }) {
  const box = useRef(null);
  const [captcha, setCaptcha] = useState(first);
  const [state, dispatch, pending] = useActionState(async (prev, fd) => {
    const result = await login(prev, fd);
    if (result?.captcha) {
      setCaptcha(result.captcha);
      if (box.current) box.current.value = '';
    }
    return result;
  }, null);
  const [loading, setLoading] = useState(false);

  function onSubmit(e) {
    e.preventDefault();
    if (pending) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  }

  async function newOne() {
    setLoading(true);
    setCaptcha(await refresh());
    if (box.current) box.current.value = '';
    setLoading(false);
  }

  return (
    <form onSubmit={onSubmit} method="post" className="form stack">
      <label>Username
        <span className="field">
          <Icon name="user" />
          <input name="username" required autoFocus autoComplete="username" />
        </span>
      </label>
      <label>Password<PasswordInput name="password" required autoComplete="current-password" /></label>
      <div className="label">Captcha
        <div className="captcha">
          <img src={captcha.image} alt="Captcha number" width={120} height={37} />
          <button type="button" className="btn ghost small" onClick={newOne} disabled={loading} aria-label="New captcha">↻</button>
        </div>
        <input ref={box} name="captcha" required inputMode="numeric" pattern="[0-9]*" maxLength={5} autoComplete="off" placeholder="Enter captcha" />
        <input type="hidden" name="captcha_token" value={captcha.token} />
      </div>
      <button className="btn" disabled={pending}>{pending ? 'Please wait…' : 'Login'}</button>
      {state?.error && <p className="msg error" role="alert">{state.error}</p>}
    </form>
  );
}
