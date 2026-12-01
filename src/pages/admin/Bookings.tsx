import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookingGrid, BookingLegend } from '../../components/BookingGrid';
import { CourtEditor } from '../../components/CourtEditor';
import { Icon } from '../../components/Icon';
import { SportBadge } from '../../components/SportIcon';
import { MEMBER_DISCOUNT, NOW_HOUR, TODAY_LABEL, findMemberByPhone, type Sport } from '../../data/mock';
import { hh, vnd } from '../../lib/format';
import { useScheduleView } from '../../lib/scheduleView';
import { loadBookingModes } from '../../lib/bookingModes';
import { useBookings } from '../../store/bookings';
import type { Booking } from '../../data/mock';
import { sportsIn, useCourts } from '../../store/courts';

type Filter = 'all' | Sport;
type Mode = 'court' | 'pickup' | 'ticket';

const MODE_NAME: Record<Exclude<Mode, 'court'>, string> = { pickup: 'pickup', ticket: 'xé vé' };
/** Nhãn hiển thị trên lịch cho ca pickup / xé vé */
const sessionLabel = (mode: 'pickup' | 'ticket', count: number, cap: number) => `${mode === 'pickup' ? 'Pickup' : 'Xé vé'} ${count}/${cap}`;

export default function Bookings() {
  const { bookings, addBooking, updateBooking, removeBooking, isFree } = useBookings();
  const { visible, updateCourt } = useCourts();
  const [view, setView] = useScheduleView();

  // ?san=cl2&gio=19 từ trang Trạng thái sân: lọc theo môn của sân và chọn sẵn ô giờ
  const [params] = useSearchParams();
  const linked = visible.find((c) => c.id === params.get('san'));
  const linkedHour = Number(params.get('gio'));
  const [filter, setFilter] = useState<Filter>(linked ? linked.sport : 'all');
  const [sel, setSel] = useState<{ courtId: string; hour: number } | null>(
    !linked
      ? { courtId: 'cl2', hour: 19 }
      : params.has('gio') && linkedHour >= view.from && linkedHour < view.to
        ? { courtId: linked.id, hour: linkedHour }
        : null,
  );
  const [dur, setDur] = useState(1);
  const [phone, setPhone] = useState('0912 345 678');
  const [weekly, setWeekly] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [modes] = useState(loadBookingModes);
  const [mode, setMode] = useState<Mode>('court');
  const [withTicket, setWithTicket] = useState(false); // kèm bán vé lượt khi đặt nguyên sân
  const [tickets, setTickets] = useState(2);
  const [cap, setCap] = useState(modes.pickupCap);
  const [players, setPlayers] = useState(1);
  const [ticketCap, setTicketCap] = useState(12);
  const [ticketStart, setTicketStart] = useState(0);
  // Ca pickup / xé vé đang mở trên lịch – bấm vào để thêm người, xé vé
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const session = bookings.find((b) => b.id === sessionId && (b.mode === 'pickup' || b.mode === 'ticket')) ?? null;

  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const sports = sportsIn(visible);
  const activeFilter: Filter = filter !== 'all' && sports.some((s) => s.id === filter) ? filter : 'all';
  const courts = useMemo(() => visible.filter((c) => activeFilter === 'all' || c.sport === activeFilter), [visible, activeFilter]);
  const gridBookings = bookings;

  const court = sel ? (visible.find((c) => c.id === sel.courtId) ?? null) : null;
  const member = findMemberByPhone(phone);

  // Vé lượt & pickup bật/tắt theo từng sân. Ở đây luôn chọn được cả 3 chế độ:
  // mở ca pickup / xé vé trên sân chưa bật sẽ tự bật chế độ đó cho sân.
  const allowTicket = !!court?.ticket;
  const bmode: Mode = mode;
  const needsEnable = !!court && bmode !== 'court' && !court[bmode];

  const fits = !!sel && !!court && sel.hour >= view.from && sel.hour + dur <= view.to && isFree(sel.courtId, sel.hour, dur);
  const subtotal = court ? court.price * dur : 0;
  const discount = member ? Math.round(subtotal * MEMBER_DISCOUNT) : 0;
  const ticketQty = bmode === 'court' && allowTicket && withTicket ? tickets : 0;
  const ticketSum = ticketQty * modes.ticketPrice;
  const total = subtotal - discount + ticketSum;

  const pick = (courtId: string, hour: number) => {
    setSel({ courtId, hour });
    setSessionId(null);
    setNotice(null);
  };

  const openSession = (b: Booking) => {
    setSessionId(b.id);
    setSel(null);
    setConfirmClose(false);
    setNotice(null);
  };

  /** Pickup: thêm / bớt người · Xé vé: xé thêm / hoàn vé */
  const changeCount = (b: Booking, d: number) => {
    const m = b.mode as 'pickup' | 'ticket';
    const capN = b.capacity ?? 0;
    const cur = (m === 'pickup' ? b.players : b.tickets) ?? 0;
    const next = Math.max(0, Math.min(capN, cur + d));
    if (next === cur) return;
    updateBooking(b.id, { ...(m === 'pickup' ? { players: next } : { tickets: next }), label: sessionLabel(m, next, capN) });
  };

  const closeSession = (b: Booking) => {
    const name = visible.find((c) => c.id === b.courtId)?.name ?? '';
    removeBooking(b.id);
    setSessionId(null);
    setConfirmClose(false);
    setNotice(`Đã huỷ ca ${b.mode === 'pickup' ? 'pickup' : 'xé vé'} ${name}, ${hh(b.start)}–${hh(b.start + b.span)}.`);
  };

  const create = (pending: boolean) => {
    if (!sel || !court || !fits) return;
    const name = member ? member.name : 'Khách lẻ';
    const extras: string[] = [];
    if (!pending && weekly) extras.push('Cố định hằng tuần');
    if (ticketQty > 0) extras.push(`+${ticketQty} vé lượt`);
    addBooking({
      courtId: sel.courtId,
      start: sel.hour,
      span: dur,
      state: pending ? 'pending' : 'booked',
      label: name,
      sub: pending ? 'Chưa cọc' : extras.join(' · ') || undefined,
      tickets: ticketQty || undefined,
    });
    setNotice(
      `${pending ? 'Đã giữ chỗ' : 'Đã xác nhận'} ${court.name}, ${hh(sel.hour)}–${hh(sel.hour + dur)} cho ${name}` +
        (ticketQty > 0 ? ` (kèm ${ticketQty} vé lượt)` : '') +
        (pending ? ' (chờ cọc).' : ` · thu ${vnd(total)}.`),
    );
    setSel(null);
    setDur(1);
    setWithTicket(false);
  };

  const createSession = (m: 'pickup' | 'ticket') => {
    if (!sel || !court || !fits) return;
    if (!court[m]) updateCourt(court.id, { [m]: true });
    const count = m === 'pickup' ? players : ticketStart;
    const capN = m === 'pickup' ? cap : ticketCap;
    const created = addBooking({
      courtId: sel.courtId,
      start: sel.hour,
      span: dur,
      state: 'booked',
      mode: m,
      ...(m === 'pickup' ? { players: count } : { tickets: count }),
      capacity: capN,
      label: sessionLabel(m, count, capN),
      sub: m === 'pickup' ? `${vnd(modes.pickupPrice)}/người` : `${vnd(modes.ticketPrice)}/vé`,
    });
    setNotice(
      `Đã mở ca ${MODE_NAME[m]} ${court.name}, ${hh(sel.hour)}–${hh(sel.hour + dur)} · ${count}/${capN} ${m === 'pickup' ? 'người' : 'vé'}.` +
        (needsEnable ? ` Đã bật ${MODE_NAME[m]} cho sân này.` : ''),
    );
    setSel(null);
    setDur(1);
    setMode('court');
    setSessionId(created.id);
  };

  const toggleEditing = () => {
    setEditing((e) => !e);
    setEditId(null);
  };

  const countFor = (courtId: string) => bookings.filter((b) => b.courtId === courtId).length;

  return (
    <div className="split" style={{ gap: 24 }}>
      <div className="wide" style={{ flex: '999 1 600px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        <header className="page-head" style={{ alignItems: 'center' }}>
          <h1 className="page-title grow">Lịch đặt sân</h1>
          <button className="btn btn-secondary btn-icon" type="button" aria-label="Ngày trước">
            <Icon name="chevronLeft" />
          </button>
          <span style={{ fontWeight: 600, minWidth: 140, textAlign: 'center' }}>{TODAY_LABEL}</span>
          <button className="btn btn-secondary btn-icon" type="button" aria-label="Ngày sau">
            <Icon name="chevronRight" />
          </button>
          <button className="btn btn-secondary" type="button">Hôm nay</button>
          <button className={'btn ' + (editing ? 'btn-primary' : 'btn-secondary')} type="button" aria-pressed={editing} onClick={toggleEditing}>
            <Icon name="sliders" />
            {editing ? 'Đang tùy chỉnh' : 'Tùy chỉnh sân'}
          </button>
        </header>

        <div role="group" aria-label="Lọc theo môn" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className={'chip' + (activeFilter === 'all' ? ' on' : '')} aria-pressed={activeFilter === 'all'} onClick={() => setFilter('all')}>
            Tất cả sân <span className="chip-count">{visible.length}</span>
          </button>
          {sports.map((s) => (
            <button
              key={s.id}
              type="button"
              className={'chip chip-ic' + (activeFilter === s.id ? ' on' : '')}
              aria-pressed={activeFilter === s.id}
              onClick={() => setFilter(s.id)}
            >
              <SportBadge sport={s.id} size={24} />
              {s.label}
              <span className="chip-count">{visible.filter((c) => c.sport === s.id).length}</span>
            </button>
          ))}
        </div>

        {editing && (
          <div className="toast info" role="status">
            <Icon name="sliders" />
            <span>Đang tùy chỉnh – bấm tên sân trên lịch hoặc trong danh sách bên phải để sửa. Thay đổi áp dụng ngay.</span>
          </div>
        )}

        <section className="card" style={{ padding: 16 }}>
          <BookingGrid
            courts={courts}
            bookings={gridBookings}
            from={view.from}
            to={view.to}
            nowHour={NOW_HOUR}
            size="lg"
            showKind
            showPrice={view.showPrice}
            dense={view.dense}
            selected={!editing && sel ? { ...sel, span: fits ? dur : 1 } : null}
            onPick={editing ? undefined : pick}
            onSessionClick={editing ? undefined : openSession}
            activeBookingId={editing ? null : sessionId}
            onCourtClick={editing ? (id) => setEditId((cur) => (cur === id ? null : id)) : undefined}
            activeCourtId={editId}
          />
          <BookingLegend withSelected={!editing} />
        </section>
      </div>

      <aside
        className="card side"
        aria-label={editing ? 'Tùy chỉnh sân' : 'Tạo đơn đặt sân'}
        style={{ flex: '1 1 340px', padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {editing ? (
          <CourtEditor editId={editId} setEditId={setEditId} view={view} setView={setView} bookingCount={countFor} onDone={toggleEditing} />
        ) : (
          <>
            {notice && (
              <div className="toast" role="status">
                <Icon name="check" />
                <span>{notice}</span>
              </div>
            )}

            {session ? (
              <SessionPanel
                b={session}
                courtName={visible.find((c) => c.id === session.courtId)?.name ?? ''}
                price={session.mode === 'pickup' ? modes.pickupPrice : modes.ticketPrice}
                confirmClose={confirmClose}
                onChange={(d) => changeCount(session, d)}
                onClose={() => (confirmClose ? closeSession(session) : setConfirmClose(true))}
                onBack={() => setSessionId(null)}
              />
            ) : !court || !sel ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="lbl">Đơn đặt sân mới</span>
                <p className="muted" style={{ fontSize: 14 }}>
                  Chọn một ô trống trên lịch để đặt nguyên sân, mở ca pickup hoặc xé vé. Bấm vào ca pickup / xé vé đang có để thêm người.
                </p>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <SportBadge sport={court.sport} size={44} />
                  <div>
                    <span className="lbl">Đơn đặt sân mới</span>
                    <h2 style={{ margin: '2px 0 0', font: '700 32px/36px var(--font-display)' }}>{court.name}</h2>
                  </div>
                </div>
                <p style={{ marginTop: -8, fontSize: 14, color: 'var(--ink-muted)' }}>
                  Chủ nhật 18/10 · <b style={{ color: 'var(--ink)' }}>{hh(sel.hour)} – {hh(sel.hour + dur)}</b>
                </p>

                <div className="field">
                  <span id="bk-mode">Chế độ đặt</span>
                  <div className="seg seg-wrap" role="radiogroup" aria-labelledby="bk-mode">
                    {([['court', 'Nguyên sân'], ['pickup', 'Pickup'], ['ticket', 'Xé vé']] as [Mode, string][]).map(([id, label]) => (
                      <button key={id} type="button" role="radio" aria-checked={bmode === id} className={bmode === id ? 'on' : ''} onClick={() => setMode(id)}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {needsEnable && (
                    <span className="field-hint">
                      {court.name} chưa bật {MODE_NAME[bmode as 'pickup' | 'ticket']} – mở ca này sẽ bật luôn cho sân.
                    </span>
                  )}
                </div>

                <label className="field">
                  Thời lượng
                  <select className="inp" value={dur} onChange={(e) => setDur(Number(e.target.value))}>
                    {[1, 2, 3].map((n) => (
                      <option key={n} value={n}>{n} giờ</option>
                    ))}
                  </select>
                </label>
                {!fits && (
                  <div className="toast warn" role="alert">
                    Khung {hh(sel.hour)}–{hh(sel.hour + dur)} bị trùng lịch hoặc quá giờ đóng cửa. Giảm thời lượng hoặc chọn ô khác.
                  </div>
                )}

                {bmode === 'pickup' && (
                  <>
                    <div className="ce-row2">
                      <label className="field">
                        Sức chứa (người)
                        <input className="inp" type="number" min={2} max={50} value={cap} onChange={(e) => setCap(Math.max(2, Math.min(50, Number(e.target.value) || 2)))} />
                      </label>
                      <label className="field">
                        Mở đầu (người)
                        <input className="inp" type="number" min={1} max={cap} value={players} onChange={(e) => setPlayers(Math.max(1, Math.min(cap, Number(e.target.value) || 1)))} />
                      </label>
                    </div>
                    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
                      <div className="line" style={{ alignItems: 'baseline' }}>
                        <span className="muted">{vnd(modes.pickupPrice)}/người · còn {Math.max(0, cap - players)} chỗ</span>
                        <span className="num" style={{ fontSize: 32, fontWeight: 600 }}>{vnd(modes.pickupPrice * players)}</span>
                      </div>
                    </div>
                    <button className="btn btn-primary" type="button" disabled={!fits} onClick={() => createSession('pickup')}>Mở trận pickup</button>
                  </>
                )}

                {bmode === 'ticket' && (
                  <>
                    <div className="ce-row2">
                      <label className="field">
                        Giới hạn vé
                        <input className="inp" type="number" min={1} max={60} value={ticketCap} onChange={(e) => { const v = Math.max(1, Math.min(60, Number(e.target.value) || 1)); setTicketCap(v); setTicketStart((n) => Math.min(n, v)); }} />
                      </label>
                      <label className="field">
                        Xé ngay (vé)
                        <input className="inp" type="number" min={0} max={ticketCap} value={ticketStart} onChange={(e) => setTicketStart(Math.max(0, Math.min(ticketCap, Number(e.target.value) || 0)))} />
                      </label>
                    </div>
                    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
                      <div className="line" style={{ alignItems: 'baseline' }}>
                        <span className="muted">{vnd(modes.ticketPrice)}/vé · còn {Math.max(0, ticketCap - ticketStart)} vé</span>
                        <span className="num" style={{ fontSize: 32, fontWeight: 600 }}>{vnd(modes.ticketPrice * ticketStart)}</span>
                      </div>
                    </div>
                    <button className="btn btn-primary" type="button" disabled={!fits} onClick={() => createSession('ticket')}>Mở ca xé vé</button>
                  </>
                )}

                {bmode === 'court' && (
                <>
                <label className="field">
                  Số điện thoại khách
                  <input className="inp" type="tel" inputMode="numeric" placeholder="09xx xxx xxx" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </label>

                {member ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderRadius: 10, background: 'var(--brand-tint)', color: 'var(--brand-ink)' }}>
                    <span className="avatar" style={{ width: 36, height: 36, background: 'var(--brand)', color: 'var(--on-brand)' }} aria-hidden="true">{member.ini}</span>
                    <div style={{ flex: 1, fontSize: 13, lineHeight: '18px' }}>
                      <b style={{ fontSize: 14 }}>{member.name}</b>
                      <br />
                      Hội viên {member.plan} · giảm {MEMBER_DISCOUNT * 100}%
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-sunken)', color: 'var(--ink-muted)', fontSize: 13 }}>
                    Khách lẻ – không có ưu đãi hội viên.
                  </div>
                )}

                <label className="check">
                  <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} /> Đặt cố định hằng tuần
                </label>

                {allowTicket && (
                  <div>
                    <label className="check">
                      <input type="checkbox" checked={withTicket} onChange={(e) => setWithTicket(e.target.checked)} /> Kèm bán vé lượt (xé vé)
                    </label>
                    {withTicket && (
                      <label className="field" style={{ marginTop: 8 }}>
                        Số vé (người)
                        <input className="inp" type="number" min={1} max={40} value={tickets} onChange={(e) => setTickets(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} />
                      </label>
                    )}
                  </div>
                )}

                <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
                  <div className="line">
                    <span className="muted">{vnd(court.price)} × {dur} giờ</span>
                    <span className="num" style={{ fontSize: 18 }}>{vnd(subtotal)}</span>
                  </div>
                  {member && (
                    <div className="line">
                      <span className="muted">Ưu đãi hội viên −{MEMBER_DISCOUNT * 100}%</span>
                      <span className="num" style={{ fontSize: 18, color: 'var(--brand)' }}>{vnd(-discount)}</span>
                    </div>
                  )}
                  {ticketQty > 0 && (
                    <div className="line">
                      <span className="muted">Vé lượt {vnd(modes.ticketPrice)} × {ticketQty}</span>
                      <span className="num" style={{ fontSize: 18 }}>{vnd(ticketSum)}</span>
                    </div>
                  )}
                  <div className="line" style={{ alignItems: 'baseline', marginTop: 4 }}>
                    <b>Tổng cộng</b>
                    <span className="num" style={{ fontSize: 32, fontWeight: 600 }}>{vnd(total)}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-secondary" type="button" style={{ flex: '1 1 120px' }} disabled={!fits} onClick={() => create(true)}>
                    Giữ chỗ, chờ cọc
                  </button>
                  <button className="btn btn-primary" type="button" style={{ flex: '1 1 120px' }} disabled={!fits} onClick={() => create(false)}>
                    Xác nhận &amp; thu tiền
                  </button>
                </div>
                </>
                )}
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

/** Quản lý một ca đang mở: pickup thêm / bớt người, xé vé thêm / hoàn vé */
function SessionPanel({
  b,
  courtName,
  price,
  confirmClose,
  onChange,
  onClose,
  onBack,
}: {
  b: Booking;
  courtName: string;
  price: number;
  confirmClose: boolean;
  onChange: (d: number) => void;
  onClose: () => void;
  onBack: () => void;
}) {
  const pickup = b.mode === 'pickup';
  const count = (pickup ? b.players : b.tickets) ?? 0;
  const cap = b.capacity ?? 0;
  const full = count >= cap;
  const unit = pickup ? 'người' : 'vé';
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className={'badge ' + (pickup ? 'b-info' : 'b-ticket')}>{pickup ? 'Pickup' : 'Xé vé'}</span>
        <button className="btn btn-ghost btn-sm" type="button" style={{ marginLeft: 'auto' }} onClick={onBack}>
          Đóng
        </button>
      </div>
      <div>
        <h2 style={{ margin: 0, font: '700 32px/36px var(--font-display)' }}>{courtName}</h2>
        <p style={{ marginTop: 4, fontSize: 14, color: 'var(--ink-muted)' }}>
          Chủ nhật 18/10 · <b style={{ color: 'var(--ink)' }}>{hh(b.start)} – {hh(b.start + b.span)}</b> · {vnd(price)}/{unit}
        </p>
      </div>

      <div className="sess-count">
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="lbl">{pickup ? 'Người đã vào trận' : 'Vé đã xé'}</span>
          <span className="num">
            {count}
            <span className="muted" style={{ fontSize: 18 }}>/{cap}</span>
          </span>
        </div>
        <div className="sess-btns">
          <button className="btn btn-secondary btn-icon" type="button" aria-label={pickup ? 'Bớt một người' : 'Hoàn một vé'} disabled={count <= 0} onClick={() => onChange(-1)}>
            −
          </button>
          <button className="btn btn-primary btn-icon" type="button" aria-label={pickup ? 'Thêm một người' : 'Xé thêm một vé'} disabled={full} onClick={() => onChange(1)}>
            +
          </button>
        </div>
      </div>
      <div className="meter" role="progressbar" aria-label={pickup ? 'Số chỗ đã có người' : 'Số vé đã xé'} aria-valuemin={0} aria-valuemax={cap} aria-valuenow={count}>
        <div style={{ width: `${cap ? (count / cap) * 100 : 0}%`, background: pickup ? 'var(--info)' : 'var(--brand)' }} />
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: -6 }}>{full ? `Đã đủ ${cap} ${unit}.` : `Còn ${cap - count} ${unit === 'người' ? 'chỗ' : 'vé'}.`}</p>

      <button className="btn btn-primary" type="button" disabled={full} onClick={() => onChange(1)}>
        {pickup ? '+ Thêm người vào trận' : 'Xé 1 vé'}
      </button>

      <div className="line" style={{ alignItems: 'baseline', borderTop: '1px solid var(--line)', paddingTop: 16 }}>
        <span className="muted">Đã thu {vnd(price)} × {count}</span>
        <span className="num" style={{ fontSize: 32, fontWeight: 600 }}>{vnd(price * count)}</span>
      </div>

      <button className={'btn ' + (confirmClose ? 'btn-danger' : 'btn-ghost')} type="button" onClick={onClose}>
        {confirmClose ? 'Xác nhận huỷ ca' : 'Huỷ ca này'}
      </button>
    </>
  );
}
