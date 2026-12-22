import ActionForm from '@/components/ActionForm';
import { requireAuth } from '@/lib/auth';
import { changeMyPassword } from '../../actions';

export default async function ChangePassword() {
  await requireAuth('/change-password');
  return (
    <>
      <div className="page-head"><div><h1>Change Password</h1><p className="sub">Other devices are logged out after the change</p></div></div>
      <div className="grid2">
        <section className="card"><h2>New password</h2>
          <ActionForm action={changeMyPassword} submit="Change password">
            <label>Current password<input name="current_password" type="password" required autoComplete="current-password" /></label>
            <label>New password<input name="new_password" type="password" required minLength={4} maxLength={50} autoComplete="new-password" /></label>
            <label>Confirm new password<input name="confirm_password" type="password" required minLength={4} maxLength={50} autoComplete="new-password" /></label>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
