import { Suspense } from 'react';
import { Explorer } from './components/Explorer';

export default function Home() {
  return (
    <Suspense fallback={<div className="shell">loading…</div>}>
      <Explorer />
    </Suspense>
  );
}
