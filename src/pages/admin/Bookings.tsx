import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookingGrid, BookingLegend } from '../../components/BookingGrid';
import { CourtEditor } from '../../components/CourtEditor';
import { Icon } from '../../components/Icon';
import { SportBadge } from '../../components/SportIcon';
import { MEMBER_DISCOUNT, NOW_HOUR, TODAY_LABEL, findMemberByPhone, type Sport } from '../../data/mock';
import { durLabel, hm, vnd } from '../../lib/format';
import { useScheduleView } from '../../lib/scheduleView';
import { PICKUP_DEFAULT_CAP, PICKUP_DEFAULT_PRICE, loadBookingModes } from '../../lib/bookingModes';
import { useBookings } from '../../store/bookings';
import type { Booking } from '../../data/mock';
import { sportsIn, useCourts } from '../../store/courts';

type Filter = 'all' | Sport;
type Mode = 'court' | 'pickup';

/** Nhãn trên lịch cho ca pickup / xé vé (một chế độ: mở sân chung, bán vé theo người) */
const sessionLabel = (count: number, cap: number) => `Pickup ${count}/${cap}`;
const toPrice = (raw: string) => Number(raw.replace(/\D/g, '').slice(0, 9)) || 0;

export default function Bookings() {
  const { bookings, addBooking, updateBooking, removeBooking, isFree } = useBookings();
  const { visible, updateCourt } = useCourts();
  const [view, setView] = useScheduleView();

  // ?san=cl2&gio=19 từ trang Trạng thái sân: lọc theo môn của sân và chọn sẵn ô giờ
  const [params] = useSearchParams();
  const linked = visible.find((c) => c.id === params.get('san'));
  const linkedHour = Number(params.get('gio'));
  const [filter, setFilter] = useState<Filter>(linked ? linked.sport : 'all');
  const [sel, setSel] = useState<{ courtId: string; start: number } | null>(
    !linked
      ? { courtId: 'cl2', start: 19 }
      : params.has('gio') && linkedHour >= view.from && linkedHour < view.to
        ? { courtId: linked.id, start: linkedHour }
        : null,
  );
  // Thời lượng tính theo giờ lẻ, bước 15 phút (0.25)
  const [dur, setDur] = useState(1);
  const [phone, setPhone] = useState('0912 345 678');
  const [weekly, setWeekly] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [modes] = useState(loadBookingModes);
  const [mode, setMode] = useState<Mode>('court');
  const [cap, setCap] = useState(PICKUP_DEFAULT_CAP);
  const [players, setPlayers] = useState(1);
  // Giá vé của ca sắp mở – đặt ngay tại đây (không cấu hình ở Cài đặt)
  const [unitPrice, setUnitPrice] = useState(PICKUP_DEFAULT_PRICE);
  // Ca pickup / xé vé đang mở trên lịch – bấm vào để thêm người, xé vé
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const session = bookings.find((b) => b.id === sessionId && b.mode === 'pickup') ?? null;

  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const sports = sportsIn(visible);
  const activeFilter: Filter = filter !== 'all' && sports.some((s) => s.id === filter) ? filter : 'all';
  const courts = useMemo(() => visible.filter((c) => activeFilter === 'all' || c.sport === activeFilter), [visible, activeFilter]);
  const gridBookings = bookings;

  const court = sel ? (visible.find((c) => c.id === sel.courtId) ?? null) : null;
  const member = findMemberByPhone(phone);

  // Pickup / xé vé bật theo từng sân; mở ca trên sân chưa bật sẽ tự bật cho sân.
  // Chỉ hiện các chế độ cơ sở đã bật trong Cài đặt → Chế độ đặt sân
  const enabled: Mode[] = (['court', 'pickup'] as Mode[]).filter((m) => modes[m]);
  const bmode: Mode = enabled.includes(mode) ? mode : enabled[0];
  const needsEnable = !!court && bmode === 'pickup' && !court.pickup;

  const fits = !!sel && !!court && sel.start >= view.from && sel.start + dur <= view.to && isFree(sel.courtId, sel.start, dur);
  const subtotal = court ? court.price * dur : 0;
  const discount = member ? Math.round(subtotal * MEMBER_DISCOUNT) : 0;
  const total = subtotal - discount;

  const pick = (courtId: string, start: number) => {
    setSel({ courtId, start });
    setSessionId(null);
    setNotice(null);
  };

  /** Đổi phút bắt đầu (0 / 15 / 30 / 45) trong giờ đang chọn */
  const setStartMin = (frac: number) => {
    if (!sel) return;
    setSel({ courtId: sel.courtId, start: Math.floor(sel.start) + frac });
  };
  const startMin = sel ? Math.round((sel.start - Math.floor(sel.start)) * 60) : 0;
  const DUR_MIN = 0.25;
  const DUR_MAX = 4;
  const stepDur = (d: number) => setDur((v) => Math.max(DUR_MIN, Math.min(DUR_MAX, Math.round((v + d) * 4) / 4)));

  const openSession = (b: Booking) => {
    setSessionId(b.id);
    setSel(null);
    setConfirmClose(false);
    setNotice(null);
  };

  /** Xé thêm vé (thêm người) hoặc hoàn vé (bớt người) */
  const changeCount = (b: Booking, d: number) => {
    const capN = b.capacity ?? 0;
    const cur = b.players ?? 0;
    const next = Math.max(0, Math.min(capN, cur + d));
    if (next === cur) return;
    updateBooking(b.id, { players: next, label: sessionLabel(next, capN) });
  };

  const closeSession = (b: Booking) => {
    const name = visible.find((c) => c.id === b.courtId)?.name ?? '';
    removeBooking(b.id);
    setSessionId(null);
    setConfirmClose(false);
    setNotice(`Đã huỷ ca pickup / xé vé ${name}, ${hm(b.start)}–${hm(b.start + b.span)}.`);
  };

  const create = (pending: boolean) => {
    if (!sel || !court || !fits) return;
    const name = member ? member.name : 'Khách lẻ';
    const extras: string[] = [];
    if (!pending && weekly) extras.push('Cố định hằng tuần');
    addBooking({
      courtId: sel.courtId,
      start: sel.start,
      span: dur,
      state: pending ? 'pending' : 'booked',
      label: name,
      sub: pending ? 'Chưa cọc' : extras.join(' · ') || undefined,
    });
    setNotice(
      `${pending ? 'Đã giữ chỗ' : 'Đã xác nhận'} ${court.name}, ${hm(sel.start)}–${hm(sel.start + dur)} cho ${name}` +
        (pending ? ' (chờ cọc).' : ` · thu ${vnd(total)}.`),
    );
    setSel(null);
    setDur(1);
  };

  const createSession = () => {
    if (!sel || !court || !fits) return;
    if (!court.pickup) updateCourt(court.id, { pickup: true });
    const created = addBooking({
      courtId: sel.courtId,
      start: sel.start,
      span: dur,
      state: 'booked',
      mode: 'pickup',
      players,
      capacity: cap,
      unitPrice,
      label: sessionLabel(players, cap),
      sub: `${vnd(unitPrice)}/vé`,
    });
    setNotice(
      `Đã mở ca pickup / xé vé ${court.name}, ${hm(sel.start)}–${hm(sel.start + dur)} · ${players}/${cap} người.` +
        (needsEnable ? ' Đã bật pickup / xé vé cho sân này.' : ''),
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
            selected={!editing && sel ? { ...sel, span: dur } : null}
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
                price={session.unitPrice ?? PICKUP_DEFAULT_PRICE}
                onPrice={(v) => updateBooking(session.id, { unitPrice: v, sub: `${vnd(v)}/vé` })}
                confirmClose={confirmClose}
                onChange={(d) => changeCount(session, d)}
                onClose={() => (confirmClose ? closeSession(session) : setConfirmClose(true))}
                onBack={() => setSessionId(null)}
              />
            ) : !court || !sel ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="lbl">Đơn đặt sân mới</span>
                <p className="muted" style={{ fontSize: 14 }}>
                  Chọn một ô trống trên lịch để đặt nguyên sân hoặc mở ca pickup / xé vé. Bấm vào ca pickup đang có để xé thêm vé.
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
                  Chủ nhật 18/10 · <b style={{ color: 'var(--ink)' }}>{hm(sel.start)} – {hm(sel.start + dur)}</b> · {durLabel(dur)}
                </p>

                <div className="field">
                  <span id="bk-mode">Chế độ đặt</span>
                  {enabled.length > 1 ? (
                  <div className="seg seg-wrap" role="radiogroup" aria-labelledby="bk-mode">
                    {([['court', 'Nguyên sân'], ['pickup', 'Pickup / Xé vé']] as [Mode, string][]).map(([id, label]) => (
                      <button key={id} type="button" role="radio" aria-checked={bmode === id} className={bmode === id ? 'on' : ''} onClick={() => setMode(id)}>
                        {label}
                      </button>
                    ))}
                  </div>
                  ) : (
                    <b style={{ fontSize: 14 }}>{bmode === 'court' ? 'Nguyên sân' : 'Pickup / Xé vé'}</b>
                  )}
                  {needsEnable && (
                    <span className="field-hint">
                      {court.name} chưa bật pickup / xé vé – mở ca này sẽ bật luôn cho sân.
                    </span>
                  )}
                </div>

                <div className="field">
                  <span id="bk-min">Giờ bắt đầu</span>
                  <div className="seg" role="radiogroup" aria-labelledby="bk-min">
                    {[0, 15, 30, 45].map((m) => (
                      <button key={m} type="button" role="radio" aria-checked={startMin === m} className={startMin === m ? 'on' : ''} onClick={() => setStartMin(m / 60)}>
                        :{String(m).padStart(2, '0')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <span>Thời lượng</span>
                  <div className="dur-step">
                    <button type="button" className="btn btn-secondary btn-icon" aria-label="Giảm 15 phút" disabled={dur <= DUR_MIN} onClick={() => stepDur(-0.25)}>−</button>
                    <b className="dur-val">{durLabel(dur)}</b>
                    <button type="button" className="btn btn-secondary btn-icon" aria-label="Thêm 15 phút" disabled={dur >= DUR_MAX} onClick={() => stepDur(0.25)}>+</button>
                  </div>
                </div>
                {!fits && (
                  <div className="toast warn" role="alert">
                    Khung {hm(sel.start)}–{hm(sel.start + dur)} bị trùng lịch hoặc quá giờ đóng cửa. Giảm thời lượng hoặc chọn ô khác.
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
                        Xé ngay (vé)
                        <input className="inp" type="number" min={1} max={cap} value={players} onChange={(e) => setPlayers(Math.max(1, Math.min(cap, Number(e.target.value) || 1)))} />
                      </label>
                    </div>
                    <PriceField value={unitPrice} onChange={setUnitPrice} />
                    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
                      <div className="line" style={{ alignItems: 'baseline' }}>
                        <span className="muted">{vnd(unitPrice)}/vé · còn {Math.max(0, cap - players)} chỗ</span>
                        <span className="num" style={{ fontSize: 32, fontWeight: 600 }}>{vnd(unitPrice * players)}</span>
                      </div>
                    </div>
                    <button className="btn btn-primary" type="button" disabled={!fits || !unitPrice} onClick={createSession}>Mở ca pickup / xé vé</button>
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

/** Quản lý một ca pickup / xé vé đang mở: xé thêm vé khi có người vào, hoàn vé khi bớt */
function SessionPanel({
  b,
  courtName,
  price,
  onPrice,
  confirmClose,
  onChange,
  onClose,
  onBack,
}: {
  b: Booking;
  courtName: string;
  price: number;
  onPrice: (v: number) => void;
  confirmClose: boolean;
  onChange: (d: number) => void;
  onClose: () => void;
  onBack: () => void;
}) {
  const count = b.players ?? 0;
  const cap = b.capacity ?? 0;
  const full = count >= cap;
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className="badge b-info">Pickup / Xé vé</span>
        <button className="btn btn-ghost btn-sm" type="button" style={{ marginLeft: 'auto' }} onClick={onBack}>
          Đóng
        </button>
      </div>
      <div>
        <h2 style={{ margin: 0, font: '700 32px/36px var(--font-display)' }}>{courtName}</h2>
        <p style={{ marginTop: 4, fontSize: 14, color: 'var(--ink-muted)' }}>
          Chủ nhật 18/10 · <b style={{ color: 'var(--ink)' }}>{hm(b.start)} – {hm(b.start + b.span)}</b> · {vnd(price)}/vé
        </p>
      </div>

      <PriceField value={price} onChange={(v) => v > 0 && onPrice(v)} />

      <div className="sess-count">
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="lbl">Vé đã xé (người vào)</span>
          <span className="num">
            {count}
            <span className="muted" style={{ fontSize: 18 }}>/{cap}</span>
          </span>
        </div>
        <div className="sess-btns">
          <button className="btn btn-secondary btn-icon" type="button" aria-label="Hoàn một vé" disabled={count <= 0} onClick={() => onChange(-1)}>
            −
          </button>
          <button className="btn btn-primary btn-icon" type="button" aria-label="Xé thêm một vé" disabled={full} onClick={() => onChange(1)}>
            +
          </button>
        </div>
      </div>
      <div className="meter" role="progressbar" aria-label="Số chỗ đã có người" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={count}>
        <div style={{ width: `${cap ? (count / cap) * 100 : 0}%`, background: 'var(--info)' }} />
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: -6 }}>{full ? `Đã đủ ${cap} người.` : `Còn ${cap - count} chỗ.`}</p>

      <button className="btn btn-primary" type="button" disabled={full} onClick={() => onChange(1)}>
        Xé 1 vé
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

/** Ô giá vé / người cho ca pickup / xé vé – đặt riêng cho từng ca */
function PriceField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <label className="field">
      Giá vé / người (₫)
      <input className="inp" inputMode="numeric" value={value ? value.toLocaleString('vi-VN') : ''} onChange={(e) => onChange(toPrice(e.target.value))} aria-invalid={!value} />
      {!value ? <span className="field-err" role="alert">Nhập giá vé.</span> : <span className="field-hint">Áp dụng cho ca này.</span>}
    </label>
  );
}
