import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { useStore } from '../store.ts';
import { canDraw3D, Stills } from './parts.tsx';
import { TimeRail } from './TimeRail.tsx';

const Stage = lazy(() => import('../scene/Stage.tsx').then((m) => ({ default: m.Stage })));

class Guard extends Component<{ children: ReactNode; instead: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override render() {
    return this.state.broken ? this.props.instead : this.props.children;
  }
}

export function StageArea() {
  const building = useStore((s) => s.building);
  const atStart = useStore((s) => s.view.kind === 'building');
  const slow = useStore((s) => s.slow);
  const [works] = useState(canDraw3D);
  const [pictures, setPictures] = useState(() => !works || new URLSearchParams(location.search).has('pictures'));
  const [rate, setRate] = useState(() => new URLSearchParams(location.search).has('rate'));
  const stills = (
    <Stills building={building}>
      <p className="hint">
        {works ? 'Pictures instead of 3D.' : 'This browser can’t draw 3D, so here are pictures.'} The floor plans, sun hours and
        search all still work.
      </p>
    </Stills>
  );
  return (
    <div className="stage">
      <div className="picture">
        {pictures ? (
          stills
        ) : (
          <Guard instead={stills}>
            <Suspense fallback={<Stills building={building} />}>
              <Stage showRate={rate} />
            </Suspense>
          </Guard>
        )}
      </div>
      <TimeRail />
      {slow && !pictures ? (
        <p className="tip">
          3D is slow on this device.{' '}
          <button type="button" className="link" onClick={() => setPictures(true)}>
            Show pictures
          </button>
        </p>
      ) : (
        atStart && !pictures && <p className="tip">Pick a flat on the building to open it</p>
      )}
      <details className="extras">
        <summary>View options</summary>
        {works && (
          <button type="button" className="link" onClick={() => setPictures(!pictures)}>
            {pictures ? 'Show 3D' : 'Show pictures instead'}
          </button>
        )}
        {!pictures && (
          <button type="button" className="link" onClick={() => setRate(!rate)}>
            {rate ? 'Hide frame rate' : 'Show frame rate'}
          </button>
        )}
      </details>
    </div>
  );
}
