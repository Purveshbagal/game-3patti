import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import Modal from '@/components/Modal';
import RowAction from '@/components/RowAction';
import StatusSelect from '@/components/StatusSelect';
import { Table } from '@/components/Tables';
import UserForm from '@/components/UserForm';
import { ROLE_LABEL } from '@/lib/access';
import { requireAuth } from '@/lib/auth';
import { num } from '@/lib/format';
import { CHILD, listUsers, newLoginId, newLoginPassword } from '@/lib/users';
import { addUser, deleteUser, setUserActive, updateUser } from '../../actions';

const Person = ({ name }) => <span className="person"><span className="avatar">{name.trim().charAt(0).toUpperCase()}</span>{name}</span>;

export default async function Users({ searchParams }) {
  const me = await requireAuth('/users');
  return me.role === 'ADMIN' ? <AdminUsers searchParams={searchParams} /> : <MyUsers me={me} />;
}

// Admin: create, edit, delete and turn users on/off. ?role= filters by designation.
async function AdminUsers({ searchParams }) {
  const wanted = String((await searchParams).role ?? '');
  const filter = wanted in CHILD && wanted !== 'ADMIN' ? wanted : null;
  const users = await listUsers();
  const rows = filter ? users.filter((u) => u.role === filter) : users;
  const parents = users.filter((u) => u.role !== 'MASTER').map(({ id, name, username, role }) => ({ id, name, username, role }));
  const loginIds = { SM: await newLoginId('SM'), AM: await newLoginId('AM'), MASTER: await newLoginId('MASTER') };
  const tabs = [['', 'All'], ['SM', 'SM'], ['AM', 'AM'], ['MASTER', 'Master']];
  return (
    <>
      <div className="page-head"><div><h1>User</h1><p className="sub">SM works under the admin, AM under an SM, Master under an AM</p></div>
        <Modal label="+ Create" title="Create user">
          <UserForm action={addUser} parents={parents} loginIds={loginIds} password={newLoginPassword()} />
        </Modal>
      </div>
      <section className="card">
        <div className="bar"><h2>History</h2>
          <nav className="tabs" aria-label="Designation">
            {tabs.map(([r, label]) => (
              <Link key={r} href={r ? `/users?role=${r}` : '/users'} className={(filter ?? '') === r ? 'on' : ''}>
                {label} <small>{num(r ? users.filter((u) => u.role === r).length : users.length)}</small>
              </Link>
            ))}
          </nav>
        </div>
        <Table head={['Created', 'Name', 'Number', 'Address', 'Designation', 'Under', 'Login ID', 'Password', '#Rev %', '#IDs', 'Status', '']} empty="No users yet">
          {rows.map((u) => (
            <tr key={u.id}>
              <td className="nowrap">{u.at}</td>
              <td><Person name={u.name} /></td><td>{u.mobile}</td><td>{u.address}</td>
              <td><span className="tag">{ROLE_LABEL[u.role]}</span></td>
              <td>{u.parent_name ? <>{u.parent_name}<br /><small className="muted">{u.parent_login}</small></> : <span className="muted">Admin</span>}</td>
              <td><code>{u.username}</code></td><td><code>{u.password}</code></td>
              <td className="r">{u.rev_percent}</td>
              <td className="r">{num(u.in_hand)}</td>
              <td><StatusSelect action={setUserActive} id={u.id} active={!!u.active} /></td>
              <td><div className="actions">
                <Modal label="Edit" title={`Edit: ${u.username}`} buttonClass="btn small ghost">
                  <ActionForm action={updateUser} submit="Save" keep>
                    <input type="hidden" name="id" value={u.id} />
                    <label>Name<input name="name" required maxLength={100} defaultValue={u.name} /></label>
                    <label>Number<input name="mobile" type="tel" required defaultValue={u.mobile} /></label>
                    <label>Address<input name="address" maxLength={300} defaultValue={u.address} /></label>
                    <label>Revenue %<input name="rev_percent" type="number" min="0" max="100" step="any" defaultValue={u.rev_percent} /></label>
                    <label>Password<input name="password" required maxLength={50} autoComplete="off" defaultValue={u.password} /></label>
                  </ActionForm>
                </Modal>
                <RowAction action={deleteUser} id={u.id} label="Delete" danger confirm={`Delete ${u.name} (${u.username})?`} />
              </div></td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}

// SM sees its AMs, AM sees its Masters (view only; the admin adds them).
async function MyUsers({ me }) {
  const label = ROLE_LABEL[CHILD[me.role]];
  const rows = await listUsers({ parentId: me.userId });
  return (
    <>
      <div className="page-head"><div><h1>User</h1><p className="sub">All {label} users under you</p></div></div>
      <section className="card"><h2>{label} users ({num(rows.length)})</h2>
        <Table head={['Created', 'Name', 'Number', 'Address', 'Login ID', '#IDs in hand', '#IDs sold', 'Status']} empty={`No ${label} users under you yet`}>
          {rows.map((u) => (
            <tr key={u.id}>
              <td className="nowrap">{u.at}</td><td><Person name={u.name} /></td><td>{u.mobile}</td><td>{u.address}</td>
              <td><code>{u.username}</code></td><td className="r">{num(u.in_hand)}</td><td className="r">{num(u.sold)}</td>
              <td><span className={`tag ${u.active ? 'good' : 'bad'}`}>{u.active ? 'Active' : 'Inactive'}</span></td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
