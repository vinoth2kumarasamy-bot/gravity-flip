export class ApiError extends Error { constructor(status, code, extra) { super(code); this.statusCode = status; this.pub = code; this.extra = extra; } }
export const fail = (s, c, x) => { throw new ApiError(s, c, x); };
