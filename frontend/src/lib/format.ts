/** 150000 -> "150.000₫" */
export function vnd(n: number): string {
  const sign = n < 0 ? '−' : '';
  return sign + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '₫';
}

/** 19 -> "19:00" */
export function hh(hour: number): string {
  return String(hour).padStart(2, '0') + ':00';
}

/** 19.25 -> "19:15" */
export function hm(t: number): string {
  const min = Math.round(t * 60);
  return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');
}

/** Thời lượng giờ lẻ -> nhãn: 1.25 -> "1 giờ 15 phút", 0.75 -> "45 phút", 2 -> "2 giờ" */
export function durLabel(h: number): string {
  const total = Math.round(h * 60);
  const g = Math.floor(total / 60);
  const m = total % 60;
  if (g && m) return `${g} giờ ${m} phút`;
  if (g) return `${g} giờ`;
  return `${m} phút`;
}
