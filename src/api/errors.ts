/** ไม่ได้รับคำตอบจาก PS เลย */
export class NetworkError extends Error {
  override name = 'NetworkError';
}

/** PS ตอบกลับมาว่าไม่สำเร็จ ตามรูปแบบในสัญญา */
export class ApiError extends Error {
  override name = 'ApiError';
  readonly status: number;
  readonly code: string;
  readonly path: string | undefined;
  readonly requestId: string | undefined;

  constructor(info: { status: number; code: string; message: string; path?: string | undefined; requestId?: string | undefined }) {
    super(info.message);
    this.status = info.status;
    this.code = info.code;
    this.path = info.path;
    this.requestId = info.requestId;
  }
}

/** PS ตอบกลับมา แต่รูปแบบไม่ตรงสัญญา */
export class ContractError extends Error {
  override name = 'ContractError';
  readonly requestId: string | undefined;

  constructor(requestId?: string) {
    super('Response does not match the API contract');
    this.requestId = requestId;
  }
}

export const isUnauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;
