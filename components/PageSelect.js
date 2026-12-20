'use client';
import { useEffect, useRef, useState } from 'react';
import { PAGES } from '@/lib/access';

// Dropdown with a tick box for each sidebar page. Sends the ticked paths as "perms".
export default function PageSelect({ value = [] }) {
  const ref = useRef(null);
  const [picked, setPicked] = useState(value);
  const boxes = () => [...ref.current.querySelectorAll('input[name="perms"]')];
  const read = () => setPicked(boxes().filter((b) => b.checked).map((b) => b.value));

  // The form clears itself after saving: update the summary too.
  useEffect(() => {
    const form = ref.current.closest('form');
    const onReset = () => setTimeout(read);
    const onClick = (e) => { if (!ref.current.contains(e.target)) ref.current.open = false; };
    form?.addEventListener('reset', onReset);
    document.addEventListener('click', onClick);
    return () => {
      form?.removeEventListener('reset', onReset);
      document.removeEventListener('click', onClick);
    };
  }, []);

  function setAll(on) {
    boxes().forEach((b) => { b.checked = on; });
    read();
  }

  const labels = PAGES.filter(([p]) => picked.includes(p)).map(([, l]) => l);
  return (
    <details ref={ref} className="multi">
      <summary className={labels.length ? '' : 'placeholder'}>
        {labels.length === PAGES.length ? 'All options' : labels.join(', ') || 'Select options'}
      </summary>
      <div className="multi-list" onChange={read}>
        <div className="multi-tools">
          <button type="button" className="link" onClick={() => setAll(true)}>Select all</button>
          <button type="button" className="link" onClick={() => setAll(false)}>Clear</button>
        </div>
        {PAGES.map(([path, label]) => (
          <label key={path} className="check">
            <input type="checkbox" name="perms" value={path} defaultChecked={value.includes(path)} />
            {label}
          </label>
        ))}
      </div>
    </details>
  );
}
