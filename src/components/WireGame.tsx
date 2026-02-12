import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

const GRID = 10;
const COLORS = ["#ff4d4f", "#52c41a", "#1890ff", "#fadb14", "#9254de", "#ff7a45", "#13c2c2", "#fa8c16"];

function randIndices(n: number, count: number) {
  const all = ([...Array(n).keys()] as number[]);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = all[i]!;
    all[i] = all[j]!;
    all[j] = tmp;
  }
  return all.slice(0, count);
}

function idxToRC(i: number) { return { r: Math.floor(i / GRID), c: i % GRID }; }
function rcToIdx(r: number, c: number) { return r * GRID + c; }

export function WireGame() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [difficulty, setDifficulty] = useState<'Easy'|'Normal'|'Hard'>('Normal');
  const [seed, setSeed] = useState(() => Date.now());

  const PRESETS: Record<string, { numColors: number; minSep: number; obstacles: number }> = {
    Easy: { numColors: 4, minSep: 4, obstacles: 4 },
    Normal: { numColors: 6, minSep: 3, obstacles: 8 },
    Hard: { numColors: 8, minSep: 2, obstacles: 18 },
  };
  const preset = PRESETS[difficulty]!;
  const colorsUsed = useMemo(() => COLORS.slice(0, preset.numColors), [difficulty, preset.numColors]);

  // Generate solvable puzzle: create non-overlapping solution paths, then expose their endpoints.
  const { endpoints, solutionPaths, obstacles } = useMemo(() => {
    const maxTries = 6;
    const totalCells = GRID * GRID;

    function neighbors(idx: number) {
      const r = Math.floor(idx / GRID), c = idx % GRID;
      const arr: number[] = [];
      if (r > 0) arr.push(rcToIdx(r - 1, c));
      if (r < GRID - 1) arr.push(rcToIdx(r + 1, c));
      if (c > 0) arr.push(rcToIdx(r, c - 1));
      if (c < GRID - 1) arr.push(rcToIdx(r, c + 1));
      return arr;
    }

    const MIN_SEP = preset.minSep; // minimum Manhattan distance between any two endpoints
    function manhattan(a: number, b: number) {
      const ar = Math.floor(a / GRID), ac = a % GRID;
      const br = Math.floor(b / GRID), bc = b % GRID;
      return Math.abs(ar - br) + Math.abs(ac - bc);
    }

    for (let attempt = 0; attempt < maxTries; attempt++) {
      const occupied = new Set<number>();
      const paths: number[][] = [];
      const obst = new Set<number>();
      // place obstacles
      const freeList = Array.from({ length: totalCells }).map((_, i) => i);
      for (let o = 0; o < preset.obstacles; o++) {
        if (freeList.length === 0) break;
        const pick = freeList[Math.floor(Math.random() * freeList.length)];
        if (pick !== undefined) obst.add(pick);
      }
      // mark obstacles as occupied so paths won't use them
      obst.forEach(n => occupied.add(n));
      const existingEndpoints: number[] = [];

      // decide lengths for each color: at least 2 cells (endpoints), vary up to 8
      const lengths: number[] = [];
      let remaining = Math.min(totalCells, colorsUsed.length * 6);
      for (let i = 0; i < colorsUsed.length; i++) {
        const maxLen = Math.max(2, Math.floor(remaining / (colorsUsed.length - i)));
        const len = Math.min(maxLen, 2 + Math.floor(Math.random() * 6));
        lengths.push(len);
        remaining -= len;
      }

      let failed = false;
      for (let ci = 0; ci < colorsUsed.length; ci++) {
        const targetLen = lengths[ci] ?? 2;
        // try multiple times to build a path of desired length
        let placed = false;
        const freeCells = Array.from({ length: totalCells }).map((_, i) => i).filter(i => !occupied.has(i));
          for (let attempt2 = 0; attempt2 < 200 && !placed; attempt2++) {
            // pick a start that is not too close to existing endpoints
            const filtered = freeCells.filter(f => existingEndpoints.every((e: number) => manhattan(e, f) >= MIN_SEP));
            if (filtered.length === 0) break;
            const start = filtered[Math.floor(Math.random() * filtered.length)]!;
            const stack: number[] = [start];
          const visited = new Set<number>(stack);
          // randomized DFS with backtracking
          while (stack.length > 0 && stack.length < targetLen) {
            const cur = stack[stack.length - 1]!;
            const nbsRaw = neighbors(cur) as number[];
            const nbs = nbsRaw.filter(n => !visited.has(n) && !occupied.has(n));
            if (nbs.length === 0) {
              // backtrack
              stack.pop();
              continue;
            }
            const nxt = nbs[Math.floor(Math.random() * nbs.length)]!;
            stack.push(nxt);
            visited.add(nxt);
          }
          if (stack.length === targetLen) {
            const a = stack[0]!, b = stack[stack.length - 1]!;
            // ensure endpoints are not too close to existing endpoints
            const bad = existingEndpoints.some((e: number) => manhattan(e, a) < MIN_SEP || manhattan(e, b) < MIN_SEP);
            if (bad) continue;
            // commit path
            stack.forEach(n => occupied.add(n));
            paths[ci] = stack.slice();
            existingEndpoints.push(a, b);
            placed = true;
          }
        }
        if (!placed) { failed = true; break; }
      }

      if (!failed) {
        const epPairs: Record<string, number[]> = {} as any;
        for (let i = 0; i < colorsUsed.length; i++) {
          const key = colorsUsed[i]!;
          const p = paths[i] || [];
          epPairs[key] = [p[0]!, p[p.length - 1]!];
        }
        return { endpoints: epPairs, solutionPaths: Object.fromEntries(colorsUsed.map((c, i) => [c, paths[i] || []])), obstacles: obst };
      }
    }

    // fallback: random distinct endpoints (guarantee at least solvable trivial paths)
    const indices = randIndices(GRID * GRID, colorsUsed.length * 2);
    const pairs: Record<string, number[]> = {} as any;
    const sol: Record<string, number[]> = {} as any;
    for (let i = 0; i < colorsUsed.length; i++) {
      const key = colorsUsed[i]!;
      pairs[key] = [indices[i * 2]!, indices[i * 2 + 1]!];
      sol[key] = [indices[i * 2]!, indices[i * 2 + 1]!];
    }
    return { endpoints: pairs, solutionPaths: sol, obstacles: new Set<number>() };
  }, [seed, difficulty]);

  const [paths, setPaths] = useState<Record<string, number[]>>({} as Record<string, number[]>);
  const [activeColor, setActiveColor] = useState<string | null>(null);
  const [currentPath, setCurrentPath] = useState<number[]>([]);
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

    const occupancy = useMemo(() => {
    const occ = new Map<number, string>();
      const ep = endpoints as Record<string, number[]>;
      Object.entries(ep).forEach(([color, arr]) => arr.forEach(i => occ.set(i, color)));
    Object.entries(paths).forEach(([color, arr]) => arr.forEach(i => occ.set(i, color)));
    if (activeColor) currentPath.forEach(i => occ.set(i, activeColor));
    // mark obstacles as occupied so user cannot draw over them
    (obstacles as Set<number>)?.forEach((i: number) => occ.set(i, 'obstacle'));
    return occ;
  }, [endpoints, paths, activeColor, currentPath, obstacles]);

  // when endpoints/colors change, reset paths
  useEffect(() => {
    setPaths(Object.fromEntries(colorsUsed.map(c => [c, []])) as Record<string, number[]>);
    setCurrentPath([]);
    setActiveColor(null);
  }, [seed, colorsUsed]);

  const startAt = useCallback((cellIdx: number) => {
    // find color either by endpoint or by existing committed path
    const ep = endpoints as Record<string, number[]>;
    const colorFromEndpoint = Object.keys(ep).find(c => ep[c]?.includes(cellIdx));
    const colorFromPath = Object.keys(paths).find(c => (paths as any)[c]?.includes(cellIdx));
    const color = colorFromEndpoint ?? colorFromPath;
    if (!color) return;
    setActiveColor(color);
    const committed = paths[color] || [];
    const posIn = committed.indexOf(cellIdx);
    if (posIn >= 0) {
      // start from the prefix up to the clicked cell
      setCurrentPath(committed.slice(0, posIn + 1));
      setPaths(prev => ({ ...prev, [color]: committed.slice(0, posIn + 1) }));
    } else {
      // clicked on an endpoint (or empty cell) — start fresh
      setCurrentPath([cellIdx]);
      setPaths(prev => ({ ...prev, [color]: [] }));
    }
    setMessage(null);
  }, [endpoints, paths]);

  function neighbor(a: number, b: number) {
    const ar = Math.floor(a / GRID), ac = a % GRID;
    const br = Math.floor(b / GRID), bc = b % GRID;
    return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
  }

  const attemptAdd = useCallback((cellIdx: number) => {
    if (!activeColor) return;
    const cur = currentPath;
    const last = cur[cur.length - 1];
    if (last === undefined) return;
    if (!neighbor(last, cellIdx)) return;
    if (cur.length >= 2 && cur[cur.length - 2] === cellIdx) {
      setCurrentPath(cur.slice(0, -1));
      return;
    }
    if (cur.includes(cellIdx)) return;
    const occ = occupancy.get(cellIdx);
    const ep = endpoints as Record<string, number[]>;
    const otherEndpointIdxs = ep[activeColor];
    const isTargetEndpoint = otherEndpointIdxs && otherEndpointIdxs.some(i => i === cellIdx);
    if (occ && occ !== activeColor && !isTargetEndpoint) return;
    setCurrentPath(prev => [...prev, cellIdx]);
  }, [activeColor, currentPath, occupancy, endpoints]);

  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      if (!draggingRef.current) return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = e.clientX - rect.left; const y = e.clientY - rect.top;
      const cw = rect.width / GRID; const ch = rect.height / GRID;
      const c = Math.floor(x / cw); const r = Math.floor(y / ch);
      if (r < 0 || r >= GRID || c < 0 || c >= GRID) return;
      const idx = rcToIdx(r, c);
      attemptAdd(idx);
    }
    window.addEventListener('pointermove', onPointerMove);
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [attemptAdd]);

  const endDrag = useCallback(() => {
    if (!activeColor) return;
    const trace = currentPath;
    const ep = endpoints as Record<string, number[]>;
    const ends = ep[activeColor] || [];
    const last = trace[trace.length - 1];
    const otherEnd = ends.find(i => i !== trace[0]);
    if (last !== undefined && otherEnd !== undefined && last === otherEnd) {
      setPaths(prev => ({ ...prev, [activeColor]: trace }));
      setMessage(null);
    } else {
      setPaths(prev => ({ ...prev, [activeColor]: prev[activeColor] || [] }));
    }
    setActiveColor(null);
    setCurrentPath([]);
    draggingRef.current = false;
    pointerIdRef.current = null;
  }, [activeColor, currentPath, endpoints]);

  function onPointerDownCell(e: React.PointerEvent, cellIdx: number) {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    draggingRef.current = true;
    pointerIdRef.current = e.pointerId;
    // start if clicking an endpoint OR an existing committed path cell
    const ep = endpoints as Record<string, number[]>;
    const isEndpoint = Object.keys(ep).some(c => ep[c]?.includes(cellIdx));
    const isPathCell = Object.keys(paths).some(c => (paths as any)[c]?.includes(cellIdx));
    if (isEndpoint || isPathCell) startAt(cellIdx);
  }

  function onPointerUpCell(e: React.PointerEvent) {
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    endDrag();
  }

  const gridColor = useMemo(() => {
    const m = new Map<number,string>();
    Object.entries(paths).forEach(([color, arr]) => arr.forEach(i => m.set(i, color)));
    if (activeColor) currentPath.forEach(i => m.set(i, activeColor));
    Object.entries(endpoints).forEach(([color, arr]) => arr.forEach(i => { if (!m.has(i)) m.set(i, color); }));
    return m;
  }, [paths, currentPath, activeColor, endpoints]);

  const cells = Array.from({ length: GRID * GRID }).map((_, i) => i);

  function pathEquals(a: number[], b: number[]) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  function pathMatchesSolution(sol: number[], p: number[]) {
    if (sol.length !== p.length) return false;
    if (pathEquals(sol, p)) return true;
    const rev = sol.slice().reverse();
    return pathEquals(rev, p);
  }

  const won = colorsUsed.every(c => {
    const sol = (solutionPaths as any)[c] || [];
    const p = paths[c] || [];
    return sol.length > 0 && pathMatchesSolution(sol, p);
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <button onClick={() => { setPaths(Object.fromEntries(colorsUsed.map(c=>[c,[]]))); setCurrentPath([]); setActiveColor(null); setMessage(null); }} className="px-3 py-1 bg-slate-800 text-white rounded">Clear</button>
          <button onClick={() => window.location.reload()} className="ml-2 px-3 py-1 bg-gray-200 rounded">New</button>
        </div>
        <div className="text-sm text-slate-700">{won ? "You win!" : message}</div>
      </div>

      <div className="flex items-center gap-3 mb-3">
        <label className="text-sm">Difficulty</label>
        <select value={difficulty} onChange={(e) => { setDifficulty(e.target.value as any); setSeed(Date.now()); }} className="p-1 border rounded">
          <option>Easy</option>
          <option>Normal</option>
          <option>Hard</option>
        </select>
        <button onClick={() => setSeed(Date.now())} className="ml-2 px-2 py-1 bg-blue-600 text-white rounded">Regenerate</button>
      </div>

      <div ref={containerRef} className="relative w-full max-h-[720px] bg-white border rounded shadow-sm" style={{ touchAction: "none", aspectRatio: `${GRID} / ${GRID}`, maxHeight: '720px', maxWidth: '720px', margin: '0 auto' }}>
        <svg className="absolute inset-0 w-full h-full" viewBox={`0 0 ${GRID} ${GRID}`} preserveAspectRatio="none" style={{ pointerEvents: 'none' }}>
          <g strokeLinecap="round" strokeLinejoin="round">
            {/* draw pipes */}
            {cells.map(i => {
              const col = gridColor.get(i);
              if (!col) return null;
              const r = Math.floor(i / GRID), c = i % GRID;
              const rightIdx = i + 1;
              const downIdx = i + GRID;
              const elems: any[] = [];
              if (c < GRID - 1 && gridColor.get(rightIdx) === col) {
                elems.push(<line key={`h-${i}`} x1={c+0.5} y1={r+0.5} x2={c+1+0.5} y2={r+0.5} stroke={col} strokeWidth={0.6} />);
              }
              if (r < GRID - 1 && gridColor.get(downIdx) === col) {
                elems.push(<line key={`v-${i}`} x1={c+0.5} y1={r+0.5} x2={c+0.5} y2={r+1+0.5} stroke={col} strokeWidth={0.6} />);
              }
              return elems;
            })}

            {/* draw obstacles */}
            {Array.from((obstacles as Set<number>) || []).map((i) => {
              const r = Math.floor(i / GRID), c = i % GRID;
              return <rect key={`o-${i}`} x={c} y={r} width={1} height={1} fill="#d1d5db" opacity={0.9} />;
            })}

            {cells.map(i => {
              const col = gridColor.get(i);
              const r = Math.floor(i / GRID), c = i % GRID;
              const ep = endpoints as Record<string, number[]>;
              const isEndpoint = Object.keys(ep).some(k => ep[k]?.includes(i));
              if (col) return <circle key={`p-${i}`} cx={c+0.5} cy={r+0.5} r={0.28} fill={col} stroke={isEndpoint ? '#fff' : 'none'} strokeWidth={isEndpoint ? 0.06 : 0} />;
              // obstacle render handled above; show endpoint if unoccupied
              if (isEndpoint) {
                const key = Object.keys(ep).find(k => ep[k]?.includes(i));
                const epCol = (key ? (ep[key] ? key : '#999') : '#999') as any;
                return <circle key={`p-${i}`} cx={c+0.5} cy={r+0.5} r={0.28} fill={epCol} stroke={'#fff'} strokeWidth={0.06} />;
              }
              return null;
            })}

            {colorsUsed.map((col, ci) => {
              const ep = endpoints as Record<string, number[]>;
              const ends = ep[col];
              if (!ends || ends[0] === undefined || ends[1] === undefined) return null;
              const a = ends[0]!, b = ends[1]!;
              const ar = Math.floor(a / GRID), ac = a % GRID;
              const br = Math.floor(b / GRID), bc = b % GRID;
              return (
                <g key={`nums-${ci}`}>
                  <text x={ac + 0.5} y={ar + 0.6} textAnchor="middle" fontSize={0.35} fontWeight={700} fill="#fff">{ci + 1}</text>
                  <text x={ac + 0.5} y={ar + 0.88} textAnchor="middle" fontSize={0.18} fill="#fff">S</text>
                  <text x={bc + 0.5} y={br + 0.6} textAnchor="middle" fontSize={0.35} fontWeight={700} fill="#fff">{ci + 1}</text>
                  <text x={bc + 0.5} y={br + 0.88} textAnchor="middle" fontSize={0.18} fill="#fff">E</text>
                </g>
              );
            })}
          </g>
        </svg>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${GRID}, 1fr)`, gridAutoRows: '1fr', width: '100%', height: '100%' }}>
          {cells.map(i => (
            <div key={i}
              onPointerDown={(e) => onPointerDownCell(e, i)}
              onPointerUp={(e) => onPointerUpCell(e)}
              onPointerEnter={(e) => { if (draggingRef.current) attemptAdd(i); }}
              className="border border-slate-100 flex items-center justify-center"
              style={{ touchAction: 'none', aspectRatio: '1 / 1', width: '100%' }}
            />
          ))}
        </div>
        {won && (
          <div className="absolute inset-0 z-20 flex items-center justify-center" style={{ pointerEvents: 'auto' }}>
            <div className="absolute inset-0 bg-black/50" />
            <div className="relative z-30 bg-white rounded p-6 text-center shadow-lg max-w-xs">
              <h2 className="text-2xl font-bold mb-2">You Win!</h2>
              <p className="mb-4">All pipes are connected.</p>
              <div className="flex justify-center gap-2">
                <button onClick={() => { setPaths(Object.fromEntries(colorsUsed.map(c=>[c,[]]))); setCurrentPath([]); setActiveColor(null); setMessage(null); }} className="px-4 py-2 bg-green-600 text-white rounded">Play Again</button>
                <button onClick={() => window.location.reload()} className="px-4 py-2 bg-gray-200 rounded">New</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default WireGame;
