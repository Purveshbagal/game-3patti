'use client';
import { startTransition, useActionState, useContext, useRef } from 'react';
import { ModalDone } from './Modal';

// Form that shows the server's message, and clears only when saving succeeded.
export default function ActionForm({ action, submit, children, className = 'form', buttonClass = 'btn', confirm, keep, onDone }) {
  const ref = useRef(null);
  const modalDone = useContext(ModalDone);
  const [state, dispatch, pending] = useActionState(async (prev, fd) => {
    const result = await action(prev, fd);
    if (result?.ok !== undefined && !keep) {
      ref.current?.reset();
      onDone?.();
    }
    if (result?.ok) modalDone?.(result.ok);
    return result;
  }, null);

  function onSubmit(e) {
    e.preventDefault();
    if (pending || (confirm && !window.confirm(confirm))) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  }

  return (
    <form ref={ref} onSubmit={onSubmit} method="post" className={className}>
      {children}
      <button className={buttonClass} disabled={pending}>{pending ? 'Please wait…' : submit}</button>
      {state?.error && <p className="msg error" role="alert">{state.error}</p>}
      {state?.ok && <p className="msg ok" role="status">{state.ok}</p>}
    </form>
  );
}
