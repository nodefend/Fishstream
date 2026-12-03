import { CloudCheck, CloudOff, Fish, LoaderCircle, UsersRound, ChevronDown } from 'lucide-react';
import type { SyncStatus, ViewMode } from '../types';

export function Header({ view, profileName, syncStatus, onViewChange, onProfiles, onSync }: { view: ViewMode; profileName: string; syncStatus: SyncStatus; onViewChange: (view: ViewMode) => void; onProfiles: () => void; onSync: () => void }) {
  const SyncIcon = syncStatus === 'syncing' ? LoaderCircle : syncStatus === 'local' || syncStatus === 'error' ? CloudOff : CloudCheck;
  return <header className="topbar"><div className="topbar-inner">
    <a href="#main" className="brand" aria-label="Fishstream — đến nội dung chính"><span className="brand-icon"><Fish size={25} strokeWidth={1.8} /></span>fishstream<span className="brand-period">.</span></a>
    <nav className="view-switch" aria-label="Chọn khoảng thời gian">{([['today', 'Hôm nay'], ['sevenDays', '7 ngày'], ['week', 'Tuần']] as const).map(([id, label]) => <button key={id} data-view={id} aria-pressed={view === id} onClick={() => onViewChange(id)}>{label}</button>)}</nav>
    <div className="header-actions"><button className={`sync-badge ${syncStatus === 'syncing' ? 'is-syncing' : ''}`} onClick={onSync} aria-label="Xem trạng thái đồng bộ mẫu"><SyncIcon size={16} /><span>{syncStatus === 'syncing' ? 'Đang đồng bộ' : syncStatus === 'synced' ? 'Đã đồng bộ' : 'Đồng bộ'}<small> · Mẫu</small></span></button><span className="header-divider" /><button className="profile-button" onClick={onProfiles} aria-label="Mở Hồ sơ mẫu và Onboarding"><span className="avatar">{profileName[0]}</span><span className="profile-name">{profileName}<small>Hồ sơ mẫu</small></span><ChevronDown size={15} /><UsersRound size={20} className="mobile-profile-icon" /></button></div>
  </div></header>;
}
