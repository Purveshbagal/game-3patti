import ActionForm from './ActionForm';

export default function RowAction({ action, id, label, confirm, danger }) {
  return (
    <ActionForm action={action} submit={label} confirm={confirm} className="inline" buttonClass={`btn small ${danger ? 'danger' : 'ghost'}`}>
      <input type="hidden" name="id" value={id} />
    </ActionForm>
  );
}
