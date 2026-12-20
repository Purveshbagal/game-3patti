import { redirect } from 'next/navigation';
import ActionForm from '@/components/ActionForm';
import { Icon } from '@/components/icons';
import PasswordInput from '@/components/PasswordInput';
import { isLoggedIn } from '@/lib/auth';
import { login } from '../actions';

export const metadata = { title: 'Admin Panel' };

export default async function Login() {
  if (await isLoggedIn()) redirect('/');
  return (
    <main className="login">
      <section className="login-brand">
        <span className="login-logo"><Icon name="shield" /></span>
        <h1>Admin Panel</h1>
        <span className="rule" />
        <small className="login-copy">© {new Date().getFullYear()} Admin Panel</small>
      </section>
      <section className="login-panel">
        <div className="login-form">
          <h2>Login</h2>
          <p className="muted">Enter your username and password to continue.</p>
          <ActionForm action={login} submit="Login" className="form stack">
            <label>Username
              <span className="field">
                <Icon name="user" />
                <input name="username" required autoFocus autoComplete="username" />
              </span>
            </label>
            <label>Password<PasswordInput name="password" required autoComplete="current-password" /></label>
          </ActionForm>
        </div>
      </section>
    </main>
  );
}
