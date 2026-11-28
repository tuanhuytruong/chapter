import { useEffect, useState } from 'react';
/** Delay only the indicator, never the action/data dispatch or completion. */
export default function useDelayedPending(pending: boolean, delay = 120) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!pending) { setVisible(false); return; }
    const timer = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(timer);
  }, [pending, delay]);
  return pending && visible;
}
