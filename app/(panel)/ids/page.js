import Link from 'next/link';
import ActionForm from '@/components/ActionForm';
import Modal from '@/components/Modal';
import RowAction from '@/components/RowAction';
import { Table } from '@/components/Tables';
import { ROLE_LABEL } from '@/lib/access';
import { can, requireAuth } from '@/lib/auth';
import { listIds } from '@/lib/db';
import { istTime, num } from '@/lib/format';
import { myIds, receivedBatches } from '@/lib/users';
import { changeIdPassword, collectIds, toggleId } from '../../actions';

// ?f=sold / unsold / (all). Sold = handed on: for the admin, sent out of stock;
// for a user, sent further down the chain.
export default async function Ids({ searchParams }) {
  const me = await requireAuth('/ids');
  const f = String((await searchParams).f ?? '');
  const filter = f === 'sold' || f === 'unsold' ? f : '';
  return me.role === 'ADMIN' ? <AdminIds filter={filter} /> : <UserIds me={me} filter={filter} />;
}

function Tabs({ rows, filter }) {
  const sold = rows.filter((r) => r.sold).length;
  const tabs = [['', 'All', rows.length], ['sold', 'Sold', sold], ['unsold', 'Not sold', rows.length - sold]];
  return (
    <nav className="tabs" aria-label="Filter">
      {tabs.map(([key, label, n]) => (
        <Link key={key} href={key ? `/ids?f=${key}` : '/ids'} className={filter === key ? 'on' : ''}>{label} <small>{num(n)}</small></Link>
      ))}
    </nav>
  );
}

const pick = (rows, filter) => (filter ? rows.filter((r) => !!r.sold === (filter === 'sold')) : rows);

async function AdminIds({ filter }) {
  const all = (await listIds()).map((g) => ({ ...g, sold: g.owner_id != null || g.customer_id != null }));
  const canEdit = await can('/create-id');
  return (
    <>
      <div className="page-head"><div><h1>ID</h1><p className="sub">Every ID and who has it now</p></div></div>
      <section className="card">
        <div className="bar"><h2>IDs</h2><Tabs rows={all} filter={filter} /></div>
        <Table head={['Created', 'ID', 'Password', 'With', '#Points', 'Status', '']} empty="No IDs here">
          {pick(all, filter).map((g) => (
            <tr key={g.id}>
              <td className="nowrap">{istTime(g.created_at)}</td>
              <td><code>{g.username}</code></td>
              <td><code>{g.password}</code>{canEdit && <>{' '}
                <Modal label="Change" title={`Change password: ${g.username}`} buttonClass="link">
                  <ActionForm action={changeIdPassword} submit="Save">
                    <input type="hidden" name="id" value={g.id} />
                    <label>New password<input name="password" required maxLength={100} autoComplete="off" /></label>
                  </ActionForm>
                </Modal></>}
              </td>
              <td>{g.customer}{g.holder_role && <> <span className="tag">{ROLE_LABEL[g.holder_role]}</span></>}
                {!!g.in_transit && <><br /><small className="muted">Not collected yet</small></>}</td>
              <td className="r">{num(g.points)}</td>
              <td><span className={`tag ${g.sold ? 'warn' : 'good'}`}>{g.sold ? 'Sold' : 'Not sold'}</span>{' '}
                {!g.active && <span className="tag bad">Blocked</span>}</td>
              <td>{canEdit && <RowAction action={toggleId} id={g.id} label={g.active ? 'Block' : 'Activate'} />}</td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}

async function UserIds({ me, filter }) {
  const incoming = await receivedBatches(me.userId, 'pending');
  const all = await myIds(me.userId);
  return (
    <>
      <div className="page-head"><div><h1>ID</h1><p className="sub">IDs you have collected</p></div></div>
      {incoming.map((b) => (
        <div key={b.id} className="notice" role="status">
          <span><b>{b.from_name}</b> sent you <b>{num(b.qty)} IDs</b> · {b.at}</span>
          <RowAction action={collectIds} id={b.id} label="Collect" />
        </div>
      ))}
      <section className="card">
        <div className="bar"><h2>My IDs</h2><Tabs rows={all} filter={filter} /></div>
        <Table head={['Received', 'ID', 'Password', 'From', 'Status', 'Now with']} empty="No IDs here">
          {pick(all, filter).map((g) => (
            <tr key={g.id}>
              <td className="nowrap">{g.received}</td>
              <td><code>{g.username}</code></td><td><code>{g.password}</code></td>
              <td>{g.from_name}</td>
              <td><span className={`tag ${g.sold ? 'warn' : 'good'}`}>{g.sold ? 'Sold' : 'Not sold'}</span>{' '}
                {!g.active && <span className="tag bad">Blocked</span>}</td>
              <td>{g.sold ? <>{g.now_with} <span className="tag">{ROLE_LABEL[g.now_role]}</span></> : <span className="muted">You</span>}</td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  );
}
