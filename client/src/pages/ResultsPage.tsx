import { AlertTriangle, ArrowLeft, LoaderCircle, RotateCw, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DISRUPTION_TYPES } from '@plan-b/shared';
import AdOverlay from '../components/AdOverlay';
import AlternativeCard from '../components/AlternativeCard';
import Layout from '../components/Layout';
import LiveConnections from '../components/LiveConnections';
import { AD_SPOTS, claimAdBreak } from '../lib/ads';
import { pickBest, sortAlternatives } from '../lib/alternatives';
import { getAlternatives } from '../lib/api';
import { hasActivePlus } from '../lib/useAccount';
import { isEmbedded, loadViewMode } from '../lib/viewMode';
import RouteMap from '../components/RouteMap';
import type { Alternative, RouteRequest, SortMode } from '../types';

const filters: { id: SortMode; label: string }[] = [
  { id: 'fastest', label: 'Schnellste' },
  { id: 'cheapest', label: 'Günstigste' },
  { id: 'sustainable', label: 'Nachhaltigste' },
];

type Status = 'loading' | 'success' | 'error';

// Entscheid pro Navigation merken, damit doppeltes Rendern (StrictMode) den
// 60-Minuten-Zähler nicht zweimal abfragt.
const adDecisions = new Map<string, boolean>();

/**
 * Werbeblock höchstens alle 60 Minuten, nie mit aktivem Plus-Abo. In der iPhone-Ansicht zeigt ihn nur
 * der iframe, nicht die äussere Seite.
 */
function adBreakFor(navigationKey: string): boolean {
  let decision = adDecisions.get(navigationKey);
  if (decision === undefined) {
    const hostsPhone = !isEmbedded && loadViewMode() === 'mobile';
    decision = !hostsPhone && !hasActivePlus() && claimAdBreak();
    adDecisions.set(navigationKey, decision);
  }
  return decision;
}

export default function ResultsPage() {
  const location = useLocation();
  const state = location.state as Partial<RouteRequest> | null;
  const origin = state?.origin || 'Bern Bahnhof';
  const destination = state?.destination || 'Wankdorf Bahnhof';
  const disruption = state?.disruption || DISRUPTION_TYPES[0];
  const originPosition = state?.originPosition;

  const [items, setItems] = useState<Alternative[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const [sort, setSort] = useState<SortMode>('fastest');
  const [attempt, setAttempt] = useState(0);
  const [showAd, setShowAd] = useState(() => adBreakFor(location.key));
  const hideAd = useCallback(() => setShowAd(false), []);

  useEffect(() => {
    let active = true;
    getAlternatives(disruption, originPosition)
      .then((data) => {
        if (!active) return;
        setItems(data.alternatives);
        setStatus('success');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [disruption, originPosition, attempt]);

  const retry = () => {
    setStatus('loading');
    setAttempt((n) => n + 1);
  };

  const sorted = useMemo(() => sortAlternatives(items, sort), [items, sort]);
  const bestId = pickBest(sorted);

  return (
    <Layout>
      {showAd && <AdOverlay ads={AD_SPOTS} onFinish={hideAd} />}
      <Link
        to="/"
        className="tap inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-wine"
      >
        <ArrowLeft size={17} /> Route ändern
      </Link>
      <div className="mt-5 grid grid-cols-1 gap-7 lg:grid-cols-[1fr_1.25fr]">
        <aside className="space-y-5">
          <RouteMap
            origin={origin}
            destination={destination}
            originPosition={state?.originPosition}
          />
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <div className="flex gap-3">
              <AlertTriangle className="shrink-0 text-amber-600" />
              <div>
                <p className="font-bold text-amber-950">{disruption}</p>
                <p className="mt-1 text-sm leading-relaxed text-amber-900">
                  Deine ursprüngliche Verbindung ist beeinträchtigt. Hier sind passende
                  Alternativen.
                </p>
              </div>
            </div>
          </div>
          <LiveConnections from={origin} to={destination} />
          <div className="rounded-2xl bg-white p-5 shadow-card">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Route</p>
            <div className="mt-3 flex gap-3 text-sm">
              {/* Routenlinie: Start als Ring, Ziel als Punkt, mittig auf die Textzeilen ausgerichtet */}
              <div className="flex flex-col items-center py-1" aria-hidden>
                <span className="h-3 w-3 rounded-full border-2 border-wine bg-white" />
                <span className="w-0.5 flex-1 bg-wine" />
                <span className="h-3 w-3 rounded-full bg-wine" />
              </div>
              <div>
                <p>{origin}</p>
                <p className="text-slate-400">nach</p>
                <p>{destination}</p>
              </div>
            </div>
          </div>
        </aside>
        <section>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-wine">Plan B für deine Reise</p>
              <h1 className="mt-1 text-3xl font-extrabold">Alternativen vergleichen</h1>
            </div>
            {status === 'success' && (
              <p className="text-sm text-slate-500">{items.length} Optionen</p>
            )}
          </div>
          <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
            {filters.map((filter) => (
              <button
                key={filter.id}
                type="button"
                aria-pressed={sort === filter.id}
                onClick={() => setSort(filter.id)}
                className={`tap whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${
                  sort === filter.id
                    ? 'bg-wine text-white'
                    : 'bg-white text-slate-600 shadow-sm hover:bg-slate-100'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
          {status === 'loading' && (
            <div className="grid min-h-64 place-items-center">
              <LoaderCircle className="animate-spin text-wine" />
            </div>
          )}
          {status === 'error' && (
            <div className="mt-5 flex flex-col items-center gap-3 rounded-2xl bg-white p-8 text-center shadow-card">
              <WifiOff className="text-slate-400" />
              <p className="font-bold">Alternativen konnten nicht geladen werden.</p>
              <p className="text-sm text-slate-500">
                Bitte prüfe deine Verbindung und versuche es erneut.
              </p>
              <button
                type="button"
                onClick={retry}
                className="mt-2 inline-flex items-center gap-2 rounded-xl bg-wine px-4 py-2.5 text-sm font-bold text-white transition hover:bg-wine/90"
              >
                <RotateCw size={16} /> Erneut versuchen
              </button>
            </div>
          )}
          {status === 'success' && (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {sorted.map((alternative) => (
                <AlternativeCard
                  key={alternative.id}
                  alternative={alternative}
                  featured={alternative.id === bestId}
                />
              ))}
            </div>
          )}
          <p className="mt-5 text-center text-xs leading-relaxed text-slate-400">
            Plan B vermittelt nur an externe Anbieter. Preise, Zeiten, Anbieterstatus und
            Kapazitäten sind Demo-Daten dieses Prototyps; die Verbindungen oben sind live.
          </p>
        </section>
      </div>
    </Layout>
  );
}
