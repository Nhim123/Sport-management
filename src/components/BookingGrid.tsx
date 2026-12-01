import { Fragment } from 'react';
import type { Booking, Court, SlotState } from '../data/mock';
import { hh, vndShort } from '../lib/format';
import { SportBadge, sportLabel } from './SportIcon';

const STATE_LABEL: Record<SlotState | 'free', string> = {
  booked: 'Đã đặt',
  class: 'Lớp học',
  pending: 'Chờ cọc',
  free: 'Trống',
};

const MODE_LABEL = { pickup: 'Pickup', ticket: 'Xé vé' } as const;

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
  selected?: { courtId: string; hour: number; span: number } | null;
  onPick?: (courtId: string, hour: number) => void;
  /** Bấm vào ca pickup / xé vé để thêm người, xé vé */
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
  const courtCol = size === 'lg' ? 196 : 156;
  const minCol = size === 'lg' ? 80 : 84;

  return (
    <div className="grid-scroll">
      <div
        className={'bgrid' + (size === 'lg' ? ' lg' : '') + (dense ? ' dense' : '')}
        style={{
          gridTemplateColumns: `${courtCol}px repeat(${hours.length}, minmax(${minCol}px, 1fr))`,
          minWidth: courtCol + hours.length * (minCol + 4),
        }}
      >
        <span className="lbl" style={{ padding: '8px 4px' }}>Sân</span>
        {hours.map((h) => (
          <span key={h} className={'lbl hour' + (h === nowHour ? ' now' : '')}>
            {hh(h)}
          </span>
        ))}

        {courts.length === 0 && (
          <p className="muted" style={{ gridColumn: '1 / -1', padding: '16px 4px', fontSize: 14 }}>
            Không có sân nào để hiển thị. Bật lại sân trong “Tùy chỉnh sân”.
          </p>
        )}

        {courts.map((c) => {
          const cells: JSX.Element[] = [];
          let h = from;
          while (h < to) {
            const b = bookings.find((x) => x.courtId === c.id && x.start <= h && h < x.start + x.span);
            if (b) {
              // Ô dừng trước lượt kế tiếp (nếu dữ liệu chồng giờ) để lễ tân vẫn thấy khách đã đặt
              const nextStart = bookings
                .filter((x) => x.courtId === c.id && x !== b && x.start > h)
                .reduce((m, x) => Math.min(m, x.start), Infinity);
              const span = Math.min(b.start + b.span, to, nextStart) - h;
              const session = b.mode === 'pickup' || b.mode === 'ticket' ? b.mode : null;
              const cls = 'slot ' + (session ? 's-' + session : 's-' + b.state) + (b.id === activeBookingId ? ' s-on' : '');
              const title = `${c.name} ${hh(h)} – ${session ? MODE_LABEL[session] : STATE_LABEL[b.state]}: ${b.label}`;
              const body = (
                <>
                  <b>{b.label}</b>
                  {b.sub && <span>{b.sub}</span>}
                </>
              );
              cells.push(
                session && onSessionClick ? (
                  <button key={h} type="button" className={cls} style={{ gridColumn: `span ${span}` }} title={title} aria-pressed={b.id === activeBookingId} onClick={() => onSessionClick(b)}>
                    {body}
                  </button>
                ) : (
                  <div key={h} className={cls} style={{ gridColumn: `span ${span}` }} title={title}>
                    {body}
                  </div>
                ),
              );
              h += span;
              continue;
            }
            const hour = h;
            const isSel = !!selected && selected.courtId === c.id && hour >= selected.hour && hour < selected.hour + selected.span;
            const aria = `${c.name} ${hh(hour)} – ${isSel ? 'Đang chọn' : STATE_LABEL.free}`;
            cells.push(
              onPick ? (
                <button
                  key={hour}
                  type="button"
                  className={'slot ' + (isSel ? 's-sel' : 's-free')}
                  aria-label={aria}
                  aria-pressed={isSel}
                  onClick={() => onPick(c.id, hour)}
                >
                  <b>{isSel && hour === selected!.hour ? 'Đang chọn' : isSel ? '' : '+'}</b>
                  {isSel && hour === selected!.hour && <span>{hh(hour)}</span>}
                </button>
              ) : (
                <div key={hour} className="slot s-free" aria-label={aria}>
                  <b>+</b>
                </div>
              ),
            );
            h += 1;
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
      <span className="badge b-info">Pickup</span>
      <span className="badge b-ticket">Xé vé</span>
      {withSelected && <span className="badge b-volt">Đang chọn</span>}
    </div>
  );
}
