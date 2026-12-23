import { redirect } from 'next/navigation';
import LoginForm from '@/components/LoginForm';
import Logo from '@/components/Logo';
import { isLoggedIn } from '@/lib/auth';
import { newCaptcha } from '@/lib/captcha';
import { getSettings } from '@/lib/db';
import { login, refreshCaptcha } from '../actions';

export const metadata = { title: 'Admin Panel' };

export default async function Login() {
  if (await isLoggedIn()) redirect('/');
  return (
    <main className="login">
      <section className="login-brand">
        <span className="login-logo"><Logo size={36} /></span>
        <h1>{(await getSettings()).business_name}</h1>
      </section>
      <section className="login-panel">
        <div className="login-form">
          <h2>Login</h2>
          <p className="muted">Enter your details to continue.</p>
          <LoginForm login={login} refresh={refreshCaptcha} captcha={await newCaptcha()} />
        </div>
      </section>
    </main>
  );
}
