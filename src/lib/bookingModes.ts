// Giá & sức chứa dùng chung cho chế độ pickup / xé vé. Lưu cùng khóa 'arena-settings'.
// Pickup và xé vé là MỘT chế độ: mở sân chung cho khách lẻ, mỗi người vào là xé một vé.
// Việc BẬT/TẮT theo từng sân (Court.pickup), cấu hình tại Lịch đặt sân → Tùy chỉnh sân.

export interface BookingModes {
  pickupCap: number; // sức chứa mặc định / ca (người)
  pickupPrice: number; // giá vé / người
}

export const DEFAULT_MODES: BookingModes = {
  pickupCap: 8,
  pickupPrice: 60000,
};

export function loadBookingModes(): BookingModes {
  try {
    const raw = localStorage.getItem('arena-settings');
    if (raw) {
      const v = JSON.parse(raw) as { booking?: Partial<BookingModes> };
      if (v.booking && typeof v.booking === 'object') {
        const { pickupCap, pickupPrice } = { ...DEFAULT_MODES, ...v.booking };
        return { pickupCap, pickupPrice };
      }
    }
  } catch {
    /* dữ liệu hỏng – dùng mặc định */
  }
  return DEFAULT_MODES;
}
