/** Uniform API error. Serialized as {error:{code,message,details?}}. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}
export const badRequest = (msg: string, details?: unknown) => new ApiError(400, 'bad_request', msg, details);
export const unauthorized = (msg = 'Phiên đăng nhập đã hết hạn') => new ApiError(401, 'unauthorized', msg);
export const forbidden = (msg = 'Bạn không có quyền thực hiện thao tác này') => new ApiError(403, 'forbidden', msg);
export const notFound = (msg = 'Không tìm thấy') => new ApiError(404, 'not_found', msg);
export const conflict = (msg: string, details?: unknown) => new ApiError(409, 'conflict', msg, details);
