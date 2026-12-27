// true once `on` has stayed true for `ms`; false the moment it turns off. The busy portal uses it
// so a load quicker than 180 ms never flashes a loading state.
import { useEffect, useState } from "react";

export function useDelayed(on: boolean, ms = 180): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!on) { setShown(false); return; }
    const t = setTimeout(() => setShown(true), ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return on && shown;
}
