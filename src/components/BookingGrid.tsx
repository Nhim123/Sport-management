import { Fragment } from 'react';
import type { Booking, Court, SlotState } from '../data/mock';
import { hm, vndShort } from '../lib/format';
import { SportBadge, sportLabel } from './SportIcon';

const STATE_LABEL: Record<SlotState | 'free', string> = {
  booked: 'Đã đặt',
  class: 'Lớp học',
  pending: 'Chờ cọc',
  free: 'Trống',
};

/** Số ô con mỗi giờ (lưới chia theo quý giờ: 15 phút) */
const Q = 4;
/** Quy về chỉ số quý giờ nguyên, tránh sai số dấu phẩy động */
const toQ = (t: number) => Math.round(t * Q);

interface Props {
  courts: Court[];
  bookings: Booking[];
  from: number;
  to: number; // giờ kết thúc (không gồm)
  nowHour?: number;
  size?: 'sm' | 'lg';
  showKind?: boolean;
  showPrice?: boolean;
  dense?: boolean;
  /** Vùng đang chọn: start/span theo giờ lẻ (bội số 0.25) */
  selected?: { courtId: string; start: number; span: number } | null;
  onPick?: (courtId: string, start: number) => void;
  /** Bấm vào ca pickup / xé vé để xé thêm vé */
  onSessionClick?: (b: Booking) => void;
  activeBookingId?: string | null;
  /** Chế độ tùy chỉnh: bấm vào tên sân để sửa */
  onCourtClick?: (courtId: string) => void;
  activeCourtId?: string | null;
}

export function BookingGrid({
  courts,
  bookings,
  from,
  to,
  nowHour,
  size = 'sm',
  showKind,
  showPrice,
  dense,
  selected,
  onPick,
  onSessionClick,
  activeBookingId,
  onCourtClick,
  activeCourtId,
}: Props) {
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const tracks = (to - from) * Q; // tổng số ô con 15 phút
  const courtCol = size === 'lg' ? 196 : 156;
  const minCol = size === 'lg' ? 80 : 84; // bề rộng mỗi giờ
  const endQ = to * Q;

  return (
    <div className="grid-scroll">
      <div
        className={'bgrid' + (size === 'lg' ? ' lg' : '') + (dense ? ' dense' : '')}
        style={{
          gridTemplateColumns: `${courtCol}px repeat(${tracks}, minmax(${minCol / Q}px, 1fr))`,
          minWidth: courtCol + hours.length * (minCol + 4),
        }}
      >
        <span className="lbl" style={{ padding: '8px 4px' }}>Sân</span>
        {hours.map((h) => (
          <span key={h} className={'lbl hour' + (h === nowHour ? ' now' : '')} style={{ gridColumn: `span ${Q}` }}>
            {hm(h)}
          </span>
        ))}

        {courts.length === 0 && (
          <p className="muted" style={{ gridColumn: '1 / -1', padding: '16px 4px', fontSize: 14 }}>
            Không có sân nào để hiển thị. Bật lại sân trong “Tùy chỉnh sân”.
          </p>
        )}

        {courts.map((c) => {
          // Các lượt đặt của sân này, quy về chỉ số quý giờ và sắp theo thời gian
          const ranges = bookings
            .filter((x) => x.courtId === c.id)
            .map((b) => ({ b, s: toQ(b.start), e: toQ(b.start + b.span) }))
            .sort((a, z) => a.s - z.s);

          const sel = selected && selected.courtId === c.id ? selected : null;
          const selQ = sel ? toQ(sel.start) : -1;
          const selEndQ = sel ? selQ + toQ(sel.span) : -1;

          const cells: JSX.Element[] = [];
          let q = from * Q;
          while (q < endQ) {
            const hit = ranges.find((r) => r.s <= q && q < r.e);
            if (hit) {
              const span = Math.min(hit.e, endQ) - q;
              const b = hit.b;
              const startT = q / Q;
              const session = b.mode === 'pickup';
              const cls = 'slot ' + (session ? 's-pickup' : 's-' + b.state) + (b.id === activeBookingId ? ' s-on' : '');
              const title = `${c.name} ${hm(startT)} – ${session ? 'Pickup / Xé vé' : STATE_LABEL[b.state]}: ${b.label}`;
              const body = (
                <>
                  <b>{b.label}</b>
                  {b.sub && <span>{b.sub}</span>}
                </>
              );
              cells.push(
                session && onSessionClick ? (
                  <button key={q} type="button" className={cls} style={{ gridColumn: `span ${span}` }} title={title} aria-pressed={b.id === activeBookingId} onClick={() => onSessionClick(b)}>
                    {body}
                  </button>
                ) : (
                  <div key={q} className={cls} style={{ gridColumn: `span ${span}` }} title={title}>
                    {body}
                  </div>
                ),
              );
              q += span;
              continue;
            }

            // Ô "đang chọn" (bóng mờ của vùng sắp đặt) – chèn thẳng vào dòng để không chồng ô
            if (sel && q === selQ) {
              const nextStart = ranges.reduce((m, r) => (r.s >= q ? Math.min(m, r.s) : m), Infinity);
              const span = Math.max(1, Math.min(selEndQ, endQ, nextStart) - q);
              cells.push(
                <button
                  key={q}
                  type="button"
                  className="slot s-sel"
                  style={{ gridColumn: `span ${span}` }}
                  aria-label={`${c.name} ${hm(sel.start)}–${hm(sel.start + sel.span)} – Đang chọn`}
                  aria-pressed
                  onClick={() => onPick?.(c.id, sel.start)}
                >
                  <b>Đang chọn</b>
                  <span>{hm(sel.start)}–{hm(sel.start + sel.span)}</span>
                </button>,
              );
              q += span;
              continue;
            }

            // Ô trống: gộp các quý giờ trống nhưng ngắt ở ranh giới từng giờ (giữ cảm giác lưới theo giờ)
            const hourBoundary = (Math.floor(q / Q) + 1) * Q;
            const nextBooking = ranges.reduce((m, r) => (r.s > q ? Math.min(m, r.s) : m), Infinity);
            const stop = Math.min(endQ, hourBoundary, nextBooking, sel && selQ > q ? selQ : Infinity);
            const span = stop - q;
            const startT = q / Q;
            const aria = `${c.name} ${hm(startT)} – ${STATE_LABEL.free}`;
            cells.push(
              onPick ? (
                <button
                  key={q}
                  type="button"
                  className="slot s-free"
                  style={{ gridColumn: `span ${span}` }}
                  aria-label={aria}
                  onClick={() => onPick(c.id, startT)}
                >
                  <b>+</b>
                </button>
              ) : (
                <div key={q} className="slot s-free" style={{ gridColumn: `span ${span}` }} aria-label={aria}>
                  <b>+</b>
                </div>
              ),
            );
            q += span;
          }

          const sub = [showKind && c.kind, showPrice && `${vndShort(c.price)}/giờ`].filter(Boolean).join(' · ');
          const inner = (
            <>
              <SportBadge sport={c.sport} size={size === 'lg' && !dense ? 34 : 28} />
              <span className="court-meta">
                <span className="court-name">{c.name}</span>
                {sub && <span className="court-sub">{sub}</span>}
              </span>
            </>
          );
          const label = `${c.name}, ${sportLabel(c.sport)}`;

          return (
            <Fragment key={c.id}>
              {onCourtClick ? (
                <button
                  type="button"
                  className={'court-cell' + (activeCourtId === c.id ? ' on' : '')}
                  aria-label={`Tùy chỉnh ${label}`}
                  aria-pressed={activeCourtId === c.id}
                  onClick={() => onCourtClick(c.id)}
                >
                  {inner}
                </button>
              ) : (
                <div className="court-cell" title={label}>
                  {inner}
                </div>
              )}
              {cells}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

export function BookingLegend({ withSelected }: { withSelected?: boolean }) {
  return (
    <div className="legend">
      <span className="badge b-success">Đã đặt</span>
      <span className="badge b-class">Lớp học / PT</span>
      <span className="badge b-warning">Chờ cọc</span>
      <span className="badge b-info">Pickup / Xé vé</span>
      {withSelected && <span className="badge b-volt">Đang chọn</span>}
    </div>
  );
}
