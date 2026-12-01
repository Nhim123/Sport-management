// Chế độ đặt sân của cơ sở: bật/tắt "Đặt nguyên sân" và "Pickup / Xé vé". Lưu cùng khóa 'arena-settings'.
// Giá vé & sức chứa pickup / xé vé KHÔNG cấu hình ở đây – lễ tân đặt riêng cho từng ca ngay tại Lịch đặt sân.

export interface BookingModes {
  /** Đặt cả sân theo giờ với giá sân */
  court: boolean;
  /** Pickup / xé vé: mở sân chung cho khách lẻ, mỗi người vào xé một vé */
  pickup: boolean;
}

export const DEFAULT_MODES: BookingModes = { court: true, pickup: true };

/** Giá trị gợi sẵn khi mở một ca pickup / xé vé mới (sửa được ngay tại Lịch đặt sân) */
export const PICKUP_DEFAULT_PRICE = 60000;
export const PICKUP_DEFAULT_CAP = 8;

export function loadBookingModes(): BookingModes {
  try {
    const raw = localStorage.getItem('arena-settings');
    if (raw) {
      const v = JSON.parse(raw) as { booking?: Partial<BookingModes> };
      const b = v.booking;
      if (b && typeof b === 'object') {
        // Dữ liệu cũ (chỉ có giá) chưa có công tắc → coi như bật cả hai; luôn giữ ít nhất một chế độ
        const court = typeof b.court === 'boolean' ? b.court : true;
        const pickup = typeof b.pickup === 'boolean' ? b.pickup : true;
        return court || pickup ? { court, pickup } : DEFAULT_MODES;
      }
    }
  } catch {
    /* dữ liệu hỏng – dùng mặc định */
  }
  return DEFAULT_MODES;
}
