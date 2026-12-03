import { BusFront, Coffee, Home, ReceiptText, ShoppingBag, Utensils, Wifi } from 'lucide-react';
import type { DashboardSnapshot } from '../types';
import { dayLabel, money } from '../model/dashboardModel';
import { SectionTitle } from './Primitives';

const categoryIcons = { food: Utensils, drink: Coffee, transport: BusFront, shopping: ShoppingBag };
export function LedgerPanel({ snapshot, dates, balanceTrial, onEvidence, onAllTransactions }: { snapshot: DashboardSnapshot; dates: string[]; balanceTrial: boolean; onEvidence: (id: string) => void; onAllTransactions: () => void }) {
  const transactions = snapshot.transactions.filter((item) => dates.includes(item.date));
  const recurring = snapshot.recurring.filter((item) => !item.optional);
  return <section className="panel ledger-panel" aria-label="Sổ cái và chi tiêu định kỳ"><SectionTitle eyebrow="NHỮNG KHOẢN CHI RÕ RÀNG" title="Dòng tiền của bạn" action={<span className="count-pill">{transactions.length} giao dịch</span>} />
    <div className="list-subheading"><h3>Giao dịch gần đây</h3><button onClick={onAllTransactions}>Xem tất cả</button></div>
    <div className="transactions">{transactions.slice(0, 4).map((item) => { const Icon = categoryIcons[item.category]; return <article className="transaction-row" key={item.id}><span className={`transaction-icon category-${item.category}`}><Icon size={17} strokeWidth={1.7} /></span><div><h4>{item.name}</h4><p>{item.date === snapshot.today ? 'Hôm nay' : dayLabel(item.date)} · {item.time}</p></div><strong>−{money(item.amount)}</strong></article>; })}{transactions.length === 0 && <p className="empty-message">Chưa có giao dịch trong khoảng này.</p>}</div>
    <div className="recurring-section"><div className="list-subheading"><h3>Khoản định kỳ sắp tới</h3><span className="quiet-label">Tháng 12</span></div>{recurring.map((item) => { const Icon = item.category === 'home' ? Home : Wifi; return <article className="recurring-row" key={item.id}><span className="recurring-icon"><Icon size={17} /></span><div><h4>{item.name}</h4><p>{item.cadence} · Đến hạn {dayLabel(item.dueDate)}</p></div><strong>{money(item.amount)}</strong><button className="icon-button" aria-label={`Xem bằng chứng ${item.name}`} onClick={() => onEvidence(item.id)}><ReceiptText size={17} /></button></article>; })}</div>
    <div className="ledger-note"><span className="note-circle">i</span><p>{balanceTrial ? 'Bản thử đã giảm 2 lượt đồ uống. Các giao dịch thực tế vẫn được giữ nguyên.' : 'Khoản dự kiến chỉ giữ tiền trong kế hoạch. Ghi nhận đã trả mới làm đổi số dư.'}</p></div>
  </section>;
}
