"use client";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Laptop3DViewer, { type ViewerApi, type ViewerState } from "@/components/Laptop3dviewer";
import PremiumGate from "@/components/PremiumGate";
import Sidebar from "@/components/Sidebar";
import { supabase, LAPTOP_SELECT, shapeLaptop, fetchLaptopById } from "@/lib/supabase";
import type { Laptop } from "@/lib/supabase";
import { fetchLaptopsSmart, DEFAULT_SMART } from "@/lib/smartFilters";

const ADMIN_PASSWORD = "admin2026.123";

/* ---------- Options that mirror what the 3D viewer supports ---------- */
const PALETTE = [
  { name: "Space Grey", hex: "#4b4f56" },
  { name: "Silver", hex: "#d6d9dd" },
  { name: "Midnight Black", hex: "#1c1e22" },
  { name: "Rose Gold", hex: "#d9b8ac" },
  { name: "Sky Blue", hex: "#8bb4d6" },
  { name: "Starlight", hex: "#e8e4dc" },
  { name: "Glacier White", hex: "#f0f2f5" },
  { name: "Cobalt Blue", hex: "#1f4e8c" },
  { name: "Forest Green", hex: "#2d5a3d" },
  { name: "Graphite", hex: "#36383d" },
];
const FINISHES = ["Matte", "Aluminum", "Glossy", "Titanium", "Carbon"];
const BACKLIGHTS = [
  { name: "Off", color: null },
  { name: "White", color: "#eef3ff" },
  { name: "Blue", color: "#4d9dff" },
  { name: "Green", color: "#5df29a" },
  { name: "Red", color: "#ff4d4d" },
  { name: "Purple", color: "#b04dff" },
  { name: "Amber", color: "#ffb84d" },
  { name: "Cyan", color: "#4dffe0" },
  { name: "Rainbow", color: "linear-gradient(90deg,#ff4d4d,#ffb84d,#5df29a,#4d9dff,#b04dff)" },
];
const BACKGROUNDS = ["Studio", "Dark", "Slate", "Warm"];
const VIEW_BUTTONS = [
  { key: "iso", label: "Angle" },
  { key: "front", label: "Front" },
  { key: "side", label: "Side" },
  { key: "top", label: "Top" },
];

/* ---------- Reading a laptop's spec text ---------- */
type SpecKey = "cpu" | "ram" | "storage" | "gpu" | "os";
type SpecItem = { key: string; label: string };
type Parsed = Record<SpecKey, SpecItem | null>;

const ATTRS: { id: SpecKey; title: string }[] = [
  { id: "cpu", title: "Processor" },
  { id: "ram", title: "Memory" },
  { id: "storage", title: "Storage" },
  { id: "gpu", title: "Graphics" },
  { id: "os", title: "Operating System" },
];

function parseSpecs(specs?: string | null): Parsed {
  const out: Parsed = { cpu: null, ram: null, storage: null, gpu: null, os: null };
  if (!specs) return out;
  const parts = specs.split(/\s*[\/,]\s*/).map((s) => s.trim()).filter(Boolean);
  for (const p of parts) {
    const low = p.toLowerCase();

    if (/windows|macos|mac os|linux|ubuntu|chrome ?os|freedos|no os/.test(low)) {
      if (!out.os) out.os = { key: low, label: p };
      continue;
    }

    const st = low.match(/(\d+(?:\.\d+)?)\s*(tb|gb)\b[^a-z]*(ssd|nvme|emmc|hdd|storage|pcie)/);
    if (st) {
      const n = parseFloat(st[1]);
      const gb = st[2] === "tb" || n <= 4 ? Math.round(n * 1000) : Math.round(n);
      if (!out.storage) out.storage = { key: String(gb), label: `${gb >= 1000 ? gb / 1000 + "TB" : gb + "GB"} SSD` };
      continue;
    }

    const rm = low.match(/(\d+)\s*gb/);
    if (rm && (/(ram|ddr|memory|unified)/.test(low) || (!out.ram && Number(rm[1]) <= 128 && !/ssd|nvme|vram/.test(low)))) {
      if (!out.ram) {
        const type = low.match(/(lpddr\w*|ddr\w*)/);
        out.ram = { key: rm[1], label: `${rm[1]}GB${type ? " " + type[1].toUpperCase() : ""}` };
      }
      continue;
    }

    if (/ryzen|core ultra|core i[3579]|core [3579]\b|snapdragon|apple m\d|\bm[1-5]\b|celeron|pentium|athlon|processor/.test(low)) {
      if (!out.cpu) out.cpu = { key: low, label: p };
      continue;
    }

    if (/radeon|geforce|rtx|gtx|quadro|nvidia|intel (arc|iris|uhd)|graphics/.test(low)) {
      if (!out.gpu) out.gpu = { key: low, label: p };
      continue;
    }
  }
  return out;
}

/* ---------- Small pieces ---------- */
function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    laptop: (<><rect x="5" y="5" width="14" height="10" rx="1" /><path d="M2 19h20" /></>),
    cpu: (<><rect x="6" y="6" width="12" height="12" rx="1" /><rect x="9.5" y="9.5" width="5" height="5" /><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" /></>),
    ram: (<><rect x="2" y="8" width="20" height="8" rx="1" /><path d="M6 16v2M10 16v2M14 16v2M18 16v2M6 11h2M11 11h2M16 11h2" /></>),
    storage: (<><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="17" cy="12" r="1.2" /><path d="M6 12h6" /></>),
    gpu: (<><rect x="2" y="7" width="18" height="10" rx="1" /><circle cx="10" cy="12" r="3" /><path d="M20 10h2v4h-2" /></>),
    os: (<><rect x="3" y="4" width="18" height="14" rx="1.5" /><path d="M3 9h18M9 21h6" /></>),
    finish: (<path d="M12 3l8 8-8 10-8-10z" />),
    light: (<><rect x="2" y="7" width="20" height="10" rx="1.5" /><path d="M6 11h1M9 11h1M12 11h1M15 11h1M18 11h1M7 14h10" /></>),
    screen: (<><rect x="3" y="4" width="18" height="12" rx="1.5" /><path d="M2 20h20" /></>),
    bg: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 15l5-5 5 5 3-3 5 5" /></>),
  };
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name] ?? paths.laptop}
    </svg>
  );
}

function Section({
  id, title, count, closed, onToggle, children,
}: {
  id: string; title: string; count?: string; closed: boolean; onToggle: (id: string) => void; children: React.ReactNode;
}) {
  return (
    <section className="cfg-section">
      <button className="cfg-section-head" onClick={() => onToggle(id)} aria-expanded={!closed}>
        <span className="cfg-section-title">{title}</span>
        <span className="cfg-section-meta">
          {count && <span>{count}</span>}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ transform: closed ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}>
            <path d="M6 15l6-6 6 6" />
          </svg>
        </span>
      </button>
      {!closed && <div className="cfg-section-body">{children}</div>}
    </section>
  );
}

function OptionCard({
  icon, swatch, title, sub, selected, onClick, disabled,
}: {
  icon?: string; swatch?: string; title: string; sub?: string; selected: boolean; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button className={`cfg-card${selected ? " cfg-card-on" : ""}`} onClick={onClick} disabled={disabled} aria-pressed={selected}>
      {swatch ? (
        <span className="cfg-swatch" style={{ background: swatch }} />
      ) : icon ? (
        <span className="cfg-card-icon"><Icon name={icon} /></span>
      ) : null}
      <span className="cfg-card-title">{title}</span>
      {sub && <span className={`cfg-card-sub${selected ? " cfg-card-sub-on" : ""}`}>{sub}</span>}
    </button>
  );
}

/* ---------- Page ---------- */
export default function View3DPage() {
  // admin (unchanged behaviour: admins keep the original side panel with Save Design / Import Model)
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [pwInput, setPwInput] = useState("");
  const [pwError, setPwError] = useState("");

  // configurator
  const [current, setCurrent] = useState<Laptop | null>(null);
  const [variants, setVariants] = useState<Laptop[]>([]);
  const [vs, setVs] = useState<ViewerState | null>(null);
  const [viewerReady, setViewerReady] = useState(false);
  const [viewerKey, setViewerKey] = useState(0);
  const apiRef = useRef<ViewerApi | null>(null);
  const lastFamily = useRef("");

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Laptop[]>([]);
  const [searching, setSearching] = useState(false);

  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [showSpecs, setShowSpecs] = useState(false);
  const [showBuy, setShowBuy] = useState(false);

  const [currency, setCurrency] = useState<"CAD" | "USD">("CAD");
  const [rate, setRate] = useState(0.73);

  const fmt = useCallback(
    (n: number) =>
      new Intl.NumberFormat("en-CA", { style: "currency", currency, maximumFractionDigits: 0 }).format(currency === "USD" ? n * rate : n),
    [currency, rate]
  );
  const fmtDelta = (d: number) => (d === 0 ? "Same price" : d > 0 ? `+${fmt(d)}` : `\u2212${fmt(Math.abs(d))}`);
  const priceOf = (l: Laptop) => l.current_price ?? 0;

  useEffect(() => {
    if (sessionStorage.getItem("admin_3d_unlocked") === "true") setIsAdmin(true);
    fetch("https://api.exchangerate-api.com/v4/latest/CAD")
      .then((r) => r.json())
      .then((d) => { if (d?.rates?.USD) setRate(d.rates.USD); })
      .catch(() => {});
  }, []);

  const resetViewer = () => {
    setViewerReady(false);
    lastFamily.current = "";
    setViewerKey((k) => k + 1);
  };

  const submitPassword = () => {
    if (pwInput === ADMIN_PASSWORD) {
      sessionStorage.setItem("admin_3d_unlocked", "true");
      setIsAdmin(true);
      setShowAdminModal(false);
      setPwInput("");
      setPwError("");
      resetViewer();
    } else {
      setPwError("Incorrect password.");
      setPwInput("");
    }
  };
  const adminLogout = () => {
    sessionStorage.removeItem("admin_3d_unlocked");
    setIsAdmin(false);
    resetViewer();
  };

  /* ----- choose the starting laptop: ?id=123 in the address, otherwise the newest in the catalog ----- */
  const chooseLaptop = useCallback((l: Laptop) => {
    setCurrent(l);
    try { window.history.replaceState(null, "", `?id=${l.id}`); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const idParam = new URLSearchParams(window.location.search).get("id");
    (async () => {
      try {
        if (idParam) {
          const l = await fetchLaptopById(Number(idParam));
          if (l) { setCurrent(l); return; }
        }
        const r = await fetchLaptopsSmart(DEFAULT_SMART, 1, 1);
        if (r.laptops[0]) chooseLaptop(r.laptops[0]);
      } catch { /* ignore */ }
    })();
  }, [chooseLaptop]);

  /* ----- catalog search (the database does the filtering, 8 results at a time) ----- */
  useEffect(() => {
    let dead = false;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetchLaptopsSmart({ ...DEFAULT_SMART, search: query.trim() }, 1, 8);
        if (!dead) setResults(r.laptops);
      } catch {
        if (!dead) setResults([]);
      } finally {
        if (!dead) setSearching(false);
      }
    }, query ? 250 : 0);
    return () => { dead = true; clearTimeout(t); };
  }, [query]);

  /* ----- other listings of the same model are the "options" ----- */
  useEffect(() => {
    if (!current) return;
    let dead = false;
    supabase
      .from("laptops")
      .select(LAPTOP_SELECT)
      .eq("brand", current.brand)
      .eq("model", current.model)
      .order("current_price", { ascending: true, nullsFirst: false })
      .limit(60)
      .then(({ data }) => {
        if (dead) return;
        const list = (data ?? []).map(shapeLaptop);
        setVariants(list);
      });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.brand, current?.model]);

  /* ----- show the model in 3D (only reloads the 3D shape when the model itself changes) ----- */
  useEffect(() => {
    if (!current || !viewerReady || !apiRef.current) return;
    const fam = `${current.brand}|${current.model}`;
    if (fam === lastFamily.current) return;
    lastFamily.current = fam;
    apiRef.current.selectLaptop(current);
  }, [current, viewerReady]);

  const onViewerChange = useCallback((s: ViewerState) => {
    setVs(s);
    setViewerReady(true);
  }, []);

  /* ----- build the option cards ----- */
  const allVariants = useMemo(() => {
    if (!current) return [] as Laptop[];
    return variants.some((v) => v.id === current.id) ? variants : [current, ...variants];
  }, [variants, current]);

  const options = useMemo(() => {
    const res: Record<SpecKey, { key: string; label: string; best: Laptop }[]> = { cpu: [], ram: [], storage: [], gpu: [], os: [] };
    if (!current) return res;
    const cur = parseSpecs(current.specs);
    for (const a of ATTRS) {
      const groups = new Map<string, { label: string; items: Laptop[] }>();
      for (const v of allVariants) {
        const p = parseSpecs(v.specs)[a.id];
        if (!p) continue;
        const g = groups.get(p.key) ?? { label: p.label, items: [] };
        g.items.push(v);
        groups.set(p.key, g);
      }
      const list: { key: string; label: string; best: Laptop }[] = [];
      groups.forEach((g, key) => {
        // Switching to an option loads the listing that keeps the most of your other choices
        const score = (c: Laptop) => {
          const pc = parseSpecs(c.specs);
          let s = 0;
          for (const o of ATTRS) if (o.id !== a.id && cur[o.id] && pc[o.id]?.key === cur[o.id]?.key) s++;
          return s;
        };
        const own = g.items.find((i) => i.id === current.id);
        const best = own ?? [...g.items].sort((x, y) => score(y) - score(x) || priceOf(x) - priceOf(y))[0];
        list.push({ key, label: g.label, best });
      });
      list.sort((x, y) => priceOf(x.best) - priceOf(y.best));
      res[a.id] = list;
    }
    return res;
  }, [allVariants, current]);

  const curParsed = current ? parseSpecs(current.specs) : null;

  const toggleSection = (id: string) => setClosed((c) => ({ ...c, [id]: !c[id] }));
  const sectionIds = ["laptop", ...ATTRS.map((a) => a.id), "color", "finish", "light", "screen", "bg"];
  const allClosed = sectionIds.every((s) => closed[s]);
  const toggleAll = () => {
    const next: Record<string, boolean> = {};
    sectionIds.forEach((s) => { next[s] = !allClosed; });
    setClosed(next);
  };

  const price = current ? priceOf(current) : 0;
  const retail = current?.retail_price ?? price;
  const hasSave = current ? retail > price && price > 0 : false;
  const savePct = hasSave ? Math.round(((retail - price) / retail) * 100) : 0;
  const links = current?.links ?? [];
  const visitUrl = current
    ? current.url || `https://www.google.com/search?q=${encodeURIComponent(current.brand + " " + current.model)}`
    : "";
  const swatches = vs?.officialColors ?? PALETTE;
  const api = apiRef.current;
  const img = (current as unknown as { image_url?: string } | null)?.image_url;

  return (
    <PremiumGate featureName="3D Viewer">
      <style>{`
        .cfg-bar { position: sticky; top: var(--topnav-h, 92px); z-index: 50; background: var(--surface); border-bottom: 1px solid var(--border); }
        .cfg-bar-in { max-width: 1280px; margin: 0 auto; padding: 12px 24px; display: flex; align-items: center; justify-content: space-between; gap: 20px; flex-wrap: wrap; }
        .cfg-grid { max-width: 1280px; margin: 0 auto; padding: 28px 24px 80px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 36px; align-items: start; }
        @media (max-width: 980px) { .cfg-grid { grid-template-columns: 1fr; } }
        @media (min-width: 981px) and (min-height: 820px) { .cfg-left { position: sticky; top: 170px; } }
        .cfg-section { border-top: 1px solid var(--border); padding: 4px 0 16px; }
        .cfg-section-head { width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 14px 0 12px; background: none; border: 0; color: var(--text); cursor: pointer; font: inherit; text-align: left; }
        .cfg-section-title { font-size: 16px; font-weight: 700; }
        .cfg-section-meta { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--text-muted); }
        .cfg-options { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; }
        .cfg-card { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; text-align: left; padding: 14px; min-height: 112px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); color: var(--text); cursor: pointer; font: inherit; transition: border-color 0.12s; }
        .cfg-card:hover:not(:disabled) { border-color: var(--accent); }
        .cfg-card:disabled { opacity: 0.5; cursor: not-allowed; }
        .cfg-card-on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
        .cfg-card-icon { color: var(--text-muted); display: inline-flex; }
        .cfg-card-title { font-size: 13.5px; line-height: 1.35; }
        .cfg-card-sub { margin-top: auto; font-size: 13px; font-weight: 700; }
        .cfg-card-sub-on { color: var(--text); }
        .cfg-swatch { width: 28px; height: 28px; border-radius: 50%; border: 1px solid rgba(128,128,128,0.4); display: inline-block; }
        .cfg-note { font-size: 12px; color: var(--text-muted); margin: 0 0 12px; }
        .cfg-input { width: 100%; box-sizing: border-box; padding: 10px 12px; font: inherit; font-size: 14px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); color: var(--text); outline: none; }
        .cfg-input:focus { border-color: var(--accent); }
        .cfg-result { width: 100%; display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 10px 12px; border: 0; border-bottom: 1px solid var(--border); background: none; color: var(--text); font: inherit; text-align: left; cursor: pointer; }
        .cfg-result:hover { background: var(--surface-2); }
        .cfg-btn { border: 1px solid var(--border); background: var(--surface); color: var(--text); border-radius: 6px; padding: 7px 12px; font: inherit; font-size: 13px; cursor: pointer; }
        .cfg-btn:hover { border-color: var(--accent); }
        .cfg-primary { background: var(--accent); color: #fff; border: 1px solid var(--accent); font-weight: 700; padding: 11px 26px; border-radius: 6px; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
        .cfg-primary:hover { opacity: 0.9; }
        .cfg-thumbs { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
        .cfg-thumb { padding: 8px 14px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); color: var(--text); font: inherit; font-size: 12.5px; cursor: pointer; }
        .cfg-thumb:hover { border-color: var(--accent); }
        .cfg-modal-bg { position: fixed; inset: 0; background: rgba(0,0,0,0.55); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; }
        .cfg-modal { width: 100%; max-width: 440px; max-height: 85vh; overflow: auto; background: var(--surface); color: var(--text); border: 1px solid var(--border); border-radius: 12px; padding: 22px; }
      `}</style>

      <div style={{ display: "flex" }}>
        <Sidebar activeKey="view3d" />
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* ---- Top bar: name, price, action ---- */}
          <div className="cfg-bar">
            <div className="cfg-bar-in">
              <div style={{ minWidth: 0 }}>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "60vw" }}>
                  {current ? `Build Your ${current.brand} ${current.model}` : "3D Configurator"}
                </h1>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                  {current ? `${current.store ? current.store + " \u00b7 " : ""}${current.release_year ?? current.date_added?.slice(0, 4) ?? ""}` : "Loading the catalog\u2026"}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{current ? fmt(price) : "\u2014"}</div>
                  {hasSave && (
                    <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      Usual <s>{fmt(retail)}</s> <b style={{ color: "var(--accent-2, #d97706)" }}>Save {savePct}%</b>
                    </div>
                  )}
                </div>
                <button className="cfg-btn" onClick={() => setCurrency((c) => (c === "CAD" ? "USD" : "CAD"))} title="Switch currency">
                  {currency}
                </button>
                <button className="cfg-primary" disabled={!current} onClick={() => setShowBuy(true)}>
                  Visit store
                </button>
              </div>
            </div>
          </div>

          <div className="cfg-grid">
            {/* ---- Left: 3D model ---- */}
            <div className="cfg-left">
              <Laptop3DViewer
                key={viewerKey}
                isAdmin={isAdmin}
                hidePanel={!isAdmin}
                apiRef={apiRef}
                onChange={onViewerChange}
              />
              <div className="cfg-thumbs">
                {VIEW_BUTTONS.map((v) => (
                  <button key={v.key} className="cfg-thumb" onClick={() => api?.goToView(v.key)}>{v.label}</button>
                ))}
                <button className="cfg-thumb" onClick={() => api?.toggleScreenFocus()}>
                  {vs?.screenFocused ? "Exit screen" : "Use the screen"}
                </button>
                <button className="cfg-thumb" onClick={() => api?.setAutoRotate(!vs?.autoRotate)}>
                  {vs?.autoRotate ? "Stop rotating" : "Rotate"}
                </button>
              </div>
              <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                <button className="cfg-btn" onClick={() => setShowSpecs(true)} disabled={!current}>View your specs</button>
                {current && (
                  <a href={`/laptop/${current.id}`} style={{ fontSize: 13, color: "var(--accent)" }}>Price history and details</a>
                )}
                <span style={{ marginLeft: "auto" }}>
                  <button className="cfg-btn" style={{ fontSize: 11 }} onClick={() => (isAdmin ? adminLogout() : setShowAdminModal(true))}>
                    {isAdmin ? "Admin: on" : "Admin"}
                  </button>
                </span>
              </div>
              <p className="cfg-note" style={{ marginTop: 10 }}>
                Drag to rotate, scroll to zoom. Colors and finishes are a preview and do not change the price.
              </p>
            </div>

            {/* ---- Right: configuration ---- */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>Configuration</h2>
                <button onClick={toggleAll} style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer", font: "inherit", fontSize: 13 }}>
                  {allClosed ? "Expand All Categories" : "Collapse All Categories"}
                </button>
              </div>

              <Section id="laptop" title="Laptop" count="5,000+ in the catalog" closed={!!closed.laptop} onToggle={toggleSection}>
                <p className="cfg-note">Search the catalog by brand, model or specs, then pick any laptop to build.</p>
                <input
                  className="cfg-input"
                  placeholder="Search, for example: thinkpad t14, macbook air, legion 5"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div style={{ marginTop: 8, border: "1px solid var(--border)", borderRadius: 6, overflow: "hidden", opacity: searching ? 0.6 : 1 }}>
                  {results.length === 0 && !searching && (
                    <div style={{ padding: 14, fontSize: 13, color: "var(--text-muted)" }}>No laptops match that search.</div>
                  )}
                  {results.map((l) => (
                    <button key={l.id} className="cfg-result" onClick={() => chooseLaptop(l)} style={l.id === current?.id ? { background: "var(--surface-2)" } : undefined}>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {l.brand} {l.model}
                        </span>
                        <span style={{ display: "block", fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {l.specs}
                        </span>
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 13.5, flexShrink: 0 }}>{fmt(priceOf(l))}</span>
                    </button>
                  ))}
                </div>
              </Section>

              {ATTRS.map((a) => {
                const opts = options[a.id];
                if (!current || opts.length === 0) return null;
                const selectedKey = curParsed?.[a.id]?.key;
                return (
                  <Section key={a.id} id={a.id} title={a.title} count={`${opts.length} option${opts.length === 1 ? "" : "s"}`} closed={!!closed[a.id]} onToggle={toggleSection}>
                    {a.id === "cpu" && opts.length > 1 && (
                      <p className="cfg-note">Options are other listings of this same model. Choosing one loads the closest matching listing and its real price.</p>
                    )}
                    <div className="cfg-options">
                      {opts.map((o) => {
                        const sel = o.key === selectedKey;
                        const delta = priceOf(o.best) - price;
                        return (
                          <OptionCard
                            key={o.key}
                            icon={a.id}
                            title={o.label}
                            sub={sel ? "Included" : fmtDelta(delta)}
                            selected={sel}
                            onClick={() => { if (!sel) chooseLaptop(o.best); }}
                          />
                        );
                      })}
                    </div>
                  </Section>
                );
              })}

              {current && allVariants.length < 2 && (
                <p className="cfg-note" style={{ marginTop: 4 }}>
                  This model is only listed in one configuration right now, so there is nothing to swap. Pick another laptop above to compare builds.
                </p>
              )}

              <Section id="color" title="Color" count={`${swatches.length} options`} closed={!!closed.color} onToggle={toggleSection}>
                {vs?.officialColors && <p className="cfg-note">Showing the colors this model really comes in.</p>}
                <div className="cfg-options">
                  {swatches.map((c) => (
                    <OptionCard key={c.hex} swatch={c.hex} title={c.name} sub="Free" selected={vs?.baseColor === c.hex} onClick={() => api?.setColor(c.hex)} disabled={!api} />
                  ))}
                </div>
              </Section>

              <Section id="finish" title="Finish" count={`${FINISHES.length} options`} closed={!!closed.finish} onToggle={toggleSection}>
                <div className="cfg-options">
                  {FINISHES.map((f, i) => (
                    <OptionCard key={f} icon="finish" title={f} sub="Free" selected={vs?.finishIndex === i} onClick={() => api?.setFinish(i)} disabled={!api} />
                  ))}
                </div>
              </Section>

              <Section id="light" title="Keyboard Backlight" count={`${BACKLIGHTS.length} options`} closed={!!closed.light} onToggle={toggleSection}>
                <div className="cfg-options">
                  {BACKLIGHTS.map((b, i) => (
                    <OptionCard key={b.name} icon={b.color ? undefined : "light"} swatch={b.color ?? undefined} title={b.name} sub="Free" selected={vs?.backlightIndex === i} onClick={() => api?.setBacklight(i)} disabled={!api} />
                  ))}
                </div>
              </Section>

              <Section id="screen" title="Screen" count="3 options" closed={!!closed.screen} onToggle={toggleSection}>
                <div className="cfg-options">
                  <OptionCard icon="screen" title="Display on" sub="Free" selected={!!vs?.displayOn} onClick={() => api?.setDisplayOn(true)} disabled={!api} />
                  <OptionCard icon="screen" title="Display off" sub="Free" selected={vs ? !vs.displayOn : false} onClick={() => api?.setDisplayOn(false)} disabled={!api} />
                  <OptionCard icon="screen" title={vs?.logoGlow ? "Logo glow on" : "Logo glow off"} sub="Tap to switch" selected={!!vs?.logoGlow} onClick={() => api?.setLogoGlow(!vs?.logoGlow)} disabled={!api} />
                </div>
                <div style={{ marginTop: 14 }}>
                  <label style={{ fontSize: 13, display: "block", marginBottom: 6 }}>
                    Screen angle: <b>{vs?.openAngle ?? 105}&deg;</b>
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={130}
                    value={vs?.openAngle ?? 105}
                    onChange={(e) => api?.setAngle(Number(e.target.value))}
                    style={{ width: "100%", accentColor: "var(--accent)" }}
                  />
                </div>
              </Section>

              <Section id="bg" title="Background" count={`${BACKGROUNDS.length} options`} closed={!!closed.bg} onToggle={toggleSection}>
                <div className="cfg-options">
                  {BACKGROUNDS.map((b, i) => (
                    <OptionCard key={b} icon="bg" title={b} sub="Free" selected={vs?.bgIndex === i} onClick={() => api?.setBackground(i)} disabled={!api} />
                  ))}
                </div>
              </Section>
            </div>
          </div>
        </div>
      </div>

      {/* ---- Specs ---- */}
      {showSpecs && current && (
        <div className="cfg-modal-bg" onClick={(e) => e.target === e.currentTarget && setShowSpecs(false)}>
          <div className="cfg-modal">
            <h3 style={{ margin: "0 0 4px", fontSize: 17 }}>{current.brand} {current.model}</h3>
            <p style={{ margin: "0 0 14px", fontSize: 12.5, color: "var(--text-muted)" }}>Specifications from the listing</p>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <tbody>
                {(current.specs ?? "").split(/\s*[\/,]\s*/).filter(Boolean).map((s, i) => (
                  <tr key={i} style={{ borderTop: "1px solid var(--border)" }}>
                    <td style={{ padding: "8px 0" }}>{s}</td>
                  </tr>
                ))}
                {current.screen_size ? (
                  <tr style={{ borderTop: "1px solid var(--border)" }}><td style={{ padding: "8px 0" }}>{current.screen_size}&quot; display</td></tr>
                ) : null}
                {current.weight_kg ? (
                  <tr style={{ borderTop: "1px solid var(--border)" }}><td style={{ padding: "8px 0" }}>{current.weight_kg} kg</td></tr>
                ) : null}
                {current.good_for ? (
                  <tr style={{ borderTop: "1px solid var(--border)" }}><td style={{ padding: "8px 0" }}>Good for: {current.good_for}</td></tr>
                ) : null}
              </tbody>
            </table>
            {img && <img src={img} alt={current.model} style={{ width: "100%", maxHeight: 160, objectFit: "contain", background: "#fff", borderRadius: 8, marginTop: 14 }} />}
            <div style={{ textAlign: "right", marginTop: 16 }}>
              <button className="cfg-btn" onClick={() => setShowSpecs(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ---- Visit store ---- */}
      {showBuy && current && (
        <div className="cfg-modal-bg" onClick={(e) => e.target === e.currentTarget && setShowBuy(false)}>
          <div className="cfg-modal">
            <h3 style={{ margin: "0 0 6px", fontSize: 17 }}>{links.length > 1 ? `${links.length} places to buy` : "Continue to the store"}</h3>
            <p style={{ margin: "0 0 16px", fontSize: 13, lineHeight: 1.6, color: "var(--text-muted)" }}>
              Prices may not be accurate. The price shown here can differ from what is on the store website, so check it there first.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {(links.length > 0 ? links : [{ id: 0, store: current.store || "Store", url: visitUrl, price: null as number | null }]).map((l, i) => (
                <button
                  key={l.id}
                  className={i === 0 ? "cfg-primary" : "cfg-btn"}
                  style={{ display: "flex", justifyContent: "space-between", width: "100%", padding: "11px 16px" }}
                  onClick={() => { window.open(l.url, "_blank"); setShowBuy(false); }}
                >
                  <span>{l.store}</span>
                  <span>{l.price != null ? fmt(l.price) : "Visit"}</span>
                </button>
              ))}
            </div>
            <button className="cfg-btn" style={{ marginTop: 12, width: "100%" }} onClick={() => setShowBuy(false)}>Cancel</button>
          </div>
        </div>
      )}

      {/* ---- Admin password ---- */}
      {showAdminModal && (
        <div className="cfg-modal-bg" onClick={(e) => e.target === e.currentTarget && setShowAdminModal(false)}>
          <div className="cfg-modal" style={{ maxWidth: 360 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 17 }}>Design Editor</h3>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--text-muted)" }}>Enter the admin password to save designs and import models.</p>
            <input
              className="cfg-input"
              type="password"
              autoFocus
              placeholder="Password"
              value={pwInput}
              onChange={(e) => { setPwInput(e.target.value); setPwError(""); }}
              onKeyDown={(e) => e.key === "Enter" && submitPassword()}
              style={pwError ? { borderColor: "#e5484d" } : undefined}
            />
            {pwError && <p style={{ fontSize: 12, color: "#e5484d", margin: "8px 0 0" }}>{pwError}</p>}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button className="cfg-btn" style={{ flex: 1 }} onClick={() => { setShowAdminModal(false); setPwInput(""); setPwError(""); }}>Cancel</button>
              <button className="cfg-primary" style={{ flex: 2, padding: "9px 12px" }} onClick={submitPassword}>Unlock</button>
            </div>
          </div>
        </div>
      )}
    </PremiumGate>
  );
}
