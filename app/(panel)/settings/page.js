import ActionForm from '@/components/ActionForm';
import Modal from '@/components/Modal';
import PageSelect from '@/components/PageSelect';
import RowAction from '@/components/RowAction';
import { Table } from '@/components/Tables';
import { pageLabel } from '@/lib/access';
import { requireAuth } from '@/lib/auth';
import { all, get, getSettings } from '@/lib/db';
import {
  addStaff, changeLogin, changeStaffPassword, deleteStaff, saveSettings, toggleStaff, updateStaffAccess,
} from '../../actions';

export default async function Settings() {
  await requireAuth('admin');
  const s = await getSettings();
  const staff = (await all('SELECT id, username, perms, active FROM staff ORDER BY id DESC')).map((r) => ({ ...r, perms: JSON.parse(r.perms) }));
  return (
    <>
      <div className="page-head"><div><h1>Setting</h1><p className="sub">Business details, admin login and access for other logins</p></div></div>
      <div className="grid2">
      <section className="card"><h2>General</h2>
        <ActionForm action={saveSettings} submit="Save" keep>
          <label>Business name<input name="business_name" required maxLength={60} defaultValue={s.business_name} /></label>
          <label>Default rate (₹ per point)<input name="default_rate" type="number" min="0" step="any" required defaultValue={s.default_rate} /></label>
        </ActionForm>
      </section>
      <section className="card"><h2>Change login</h2>
        <ActionForm action={changeLogin} submit="Change login">
          <label>Username<input name="username" required maxLength={60} autoComplete="username" defaultValue={(await get('SELECT username FROM admin')).username} /></label>
          <label>Current password<input name="current_password" type="password" required autoComplete="current-password" /></label>
          <label>New password<input name="new_password" type="password" required minLength={6} autoComplete="new-password" /></label>
          <label>Confirm new password<input name="confirm_password" type="password" required minLength={6} autoComplete="new-password" /></label>
        </ActionForm>
      </section>
      </div>

      <section className="card access">
        <div className="bar"><h2>Give access</h2><span className="muted">The login sees the same data and works the same way, but only the ticked options</span></div>
        <ActionForm action={addStaff} submit="Give access">
          <div className="label">Options<PageSelect /></div>
          <label>Username<input name="username" required maxLength={60} autoComplete="off" /></label>
          <label>Password<input name="password" type="password" required minLength={6} maxLength={100} autoComplete="new-password" /></label>
        </ActionForm>
        <Table head={['Username', 'Access', 'Status', '']} empty="No other logins yet">
          {staff.map((u) => (
            <tr key={u.id}>
              <td><span className="person"><span className="avatar">{u.username.charAt(0).toUpperCase()}</span>{u.username}</span></td>
              <td><div className="tags">{u.perms.map((p) => <span key={p} className="tag">{pageLabel(p)}</span>)}</div></td>
              <td><span className={`tag ${u.active ? 'good' : 'bad'}`}>{u.active ? 'Active' : 'Blocked'}</span></td>
              <td><div className="actions">
                <Modal label="Edit access" title={`Access: ${u.username}`} buttonClass="btn small ghost">
                  <ActionForm action={updateStaffAccess} submit="Save" keep>
                    <input type="hidden" name="id" value={u.id} />
                    <div className="label">Options<PageSelect value={u.perms} /></div>
                  </ActionForm>
                </Modal>
                <Modal label="Password" title={`Change password: ${u.username}`} buttonClass="btn small ghost">
                  <ActionForm action={changeStaffPassword} submit="Save">
                    <input type="hidden" name="id" value={u.id} />
                    <label>New password<input name="password" type="password" required minLength={6} maxLength={100} autoComplete="new-password" /></label>
                  </ActionForm>
                </Modal>
                <RowAction action={toggleStaff} id={u.id} label={u.active ? 'Block' : 'Activate'} />
                <RowAction action={deleteStaff} id={u.id} label="Delete" danger confirm={`Delete login ${u.username}?`} />
              </div></td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
