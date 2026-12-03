import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Leaf, Sparkles, X } from 'lucide-react';
import type { DashboardRepository, SyncStatus } from './types';
import { Header } from './components/Header';
import { SummaryCards } from './components/SummaryCards';
import { MealPlanner } from './components/MealPlanner';
import { LedgerPanel } from './components/LedgerPanel';
import { QuickSimulations } from './components/QuickSimulations';
import { DashboardDialogs, type ModalState } from './components/DashboardDialogs';
import { useDashboard } from './state/useDashboard';
import { prettyDate, viewDates } from './model/dashboardModel';

export function Dashboard({ repository }: { repository: DashboardRepository }) {
  const { state, dispatch, error } = useDashboard(repository);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [notice, setNotice] = useState('');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (syncTimer.current) clearTimeout(syncTimer.current); }, []);
  const synchronize = () => { setSyncStatus('syncing'); if (syncTimer.current) clearTimeout(syncTimer.current); syncTimer.current = setTimeout(() => setSyncStatus('synced'), 800); };
  if (error) return <main className="loading-screen"><h1>Chờ mình một chút nhé</h1><p>{error}</p><button className="button primary" onClick={() => window.location.reload()}>Tải lại</button></main>;
  if (!state) return <main className="loading-screen" role="status"><Leaf className="loading-leaf" size={32} /><h1>Đang chuẩn bị một ngày vừa vặn…</h1></main>;
  const profile = state.profiles[state.activeProfile];
  const dates = viewDates(profile.snapshot.today, state.view);
  return <><a className="skip-link" href="#main">Đến nội dung chính</a><Header view={state.view} profileName={profile.snapshot.profile.name} syncStatus={syncStatus} onViewChange={(view) => dispatch({ type: 'view', view })} onProfiles={() => setModal({ type: 'profiles' })} onSync={() => setModal({ type: 'sync' })} />
    <main id="main" className="dashboard-container"><div className="page-heading"><div><div className="greeting-kicker"><span className="greeting-line" />MỘT NGÀY VỪA VẶN</div><h1>Chào {profile.snapshot.profile.name}, cùng chi tiêu nhẹ nhàng<span>.</span></h1><p>Giữ tiền cho điều cần thiết, dành chỗ cho điều bạn thích.</p></div><div className="date-badge"><CalendarDays size={16} /><span>{prettyDate(profile.snapshot.today)}</span></div></div>
      <div className="demo-strip"><span className="demo-chip">Dữ liệu mẫu</span><p>Thử thay đổi thoải mái, để tìm một kế hoạch vừa với mình.</p><span className="demo-strip-end"><Leaf size={14} />Mỗi bước nhỏ đều có ý nghĩa</span></div>
      <div className="notice-container" aria-live="polite" aria-atomic="true">{notice && <div className="toast"><Check size={17} /><span>{notice}</span><button className="icon-button" onClick={() => setNotice('')} aria-label="Ẩn thông báo"><X size={16} /></button></div>}</div>
      <SummaryCards profile={profile} onBalance={() => setModal({ type: 'balance' })} onUndoBalance={() => { dispatch({ type: 'balance', active: false }); setNotice('Đã hoàn tác bản thử. Kế hoạch trở lại như trước.'); }} onGoal={() => setModal({ type: 'goal' })} onReplan={() => setModal({ type: 'replan' })} onCalculation={() => setModal({ type: 'calculation' })} />
      <div className="main-grid"><MealPlanner profile={profile} dates={dates} selectedDate={state.selectedDate} onDate={(date) => dispatch({ type: 'date', date })} onSwap={(mealId) => setModal({ type: 'swap', mealId })} onIngredients={() => setModal({ type: 'ingredients' })} onPreferences={() => setModal({ type: 'preferences' })} onReplan={() => setModal({ type: 'replan' })} /><LedgerPanel snapshot={profile.snapshot} dates={dates} balanceTrial={profile.balanceTrial} onEvidence={(expenseId) => setModal({ type: 'evidence', expenseId })} onAllTransactions={() => setModal({ type: 'transactions' })} /></div>
      <QuickSimulations profile={profile} onChange={(changes) => dispatch({ type: 'scenario', changes })} />
      <footer className="dashboard-footer"><a href="#main" aria-label="Về đầu Dashboard"><Leaf size={14} />fishstream.</a><p>Một chút rõ ràng hôm nay. Một chút an tâm ngày mai.</p><span>Bản trải nghiệm · Tháng 12/2026</span></footer>
    </main>{modal && <DashboardDialogs key={JSON.stringify(modal)} modal={modal} state={state} dates={dates} syncStatus={syncStatus} onSync={synchronize} dispatch={dispatch} onClose={() => setModal(null)} notify={setNotice} />}
  </>;
}
